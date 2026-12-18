import { debounce } from 'es-toolkit';

import type { ReadonlyURL } from '$app/state';

import type { SearchAttributeFilter } from '$lib/models/search-attribute-filters';
import { currentPageKey } from '$lib/stores/pagination';
import {
  type FilterParameters,
  SEARCH_ATTRIBUTE_TYPE,
  type SearchAttributes,
} from '$lib/types/workflows';
import {
  hasMixedOrGroup,
  hasUnsupportedQuery,
} from '$lib/utilities/query/column-filter';
import { toListWorkflowQueryFromFilters } from '$lib/utilities/query/filter-workflow-query';

import { tokenize } from './tokenize';
import { isValidDate } from '../format-date';
import {
  isBetween,
  isConditional,
  isJoin,
  isNullConditional,
  isParenthesis,
} from '../is';
import { durationKeys } from '../to-duration';
import { updateQueryParameters } from '../update-query-parameters';
type Tokens = string[];
export type ParsedParameters = FilterParameters & { timeRange?: string };

const is =
  (identifier: string) =>
  (token: string): boolean => {
    if (token.toLowerCase() === identifier.toLowerCase()) return true;
    return false;
  };

const getOneAhead = (tokens: Tokens, index: number): string =>
  tokens[index + 1];

const getTwoAhead = (tokens: Tokens, index: number): string =>
  tokens[index + 2];

const getThreeAhead = (tokens: Tokens, index: number): string =>
  tokens[index + 3];

const getTwoBehind = (tokens: Tokens, index: number): string =>
  tokens[index - 2];

export const getLargestDurationUnit = (
  duration: Duration,
): Duration | undefined => {
  if (!duration) return undefined;
  for (const key of durationKeys) {
    if (duration[key]) {
      return { [key]: duration[key] };
    }
  }
};

const isDatetimeStatement = is(SEARCH_ATTRIBUTE_TYPE.DATETIME);
const isBoolStatement = is(SEARCH_ATTRIBUTE_TYPE.BOOL);
const isNot = is('not');

const startsStatement = (previousToken: string | undefined): boolean =>
  previousToken === undefined ||
  previousToken === '(' ||
  isJoin(previousToken) ||
  isNot(previousToken);

const extractNegations = (
  tokens: Tokens,
  attributes: SearchAttributes,
): {
  tokens: Tokens;
  negatedIndexes: Set<number>;
  hasUnsupportedNegation: boolean;
} => {
  const remainingTokens: Tokens = [];
  const negatedIndexes = new Set<number>();
  let negateNextToken = false;
  let hasUnsupportedNegation = false;

  tokens.forEach((token, index) => {
    const previousToken = tokens[index - 1];
    const nextToken = getOneAhead(tokens, index);

    if (isNot(token) && attributes[nextToken]) {
      negateNextToken = true;
      return;
    }

    if (isNot(token) && attributes[previousToken] && isConditional(nextToken)) {
      const attributeIndex = remainingTokens.length - 1;
      if (negatedIndexes.has(attributeIndex)) {
        negatedIndexes.delete(attributeIndex);
      } else {
        negatedIndexes.add(attributeIndex);
      }
      return;
    }

    if (negateNextToken) {
      negatedIndexes.add(remainingTokens.length);
      negateNextToken = false;
    }

    if (
      isNot(token) &&
      (startsStatement(previousToken) || attributes[previousToken])
    ) {
      hasUnsupportedNegation = true;
    }

    remainingTokens.push(token);
  });

  return { tokens: remainingTokens, negatedIndexes, hasUnsupportedNegation };
};

const changesMeaningWhenCombined = (
  filters: SearchAttributeFilter[],
): boolean => {
  const combined = combineFilters(filters.map((filter) => ({ ...filter })));
  const operatorChanged = combined.some(
    (filter, index) => filter.operator !== filters[index].operator,
  );
  if (operatorChanged) return true;

  const parenthesisChanged = combined.some(
    (filter, index) => filter.parenthesis !== filters[index].parenthesis,
  );
  const operators = new Set(
    filters.map((filter) => filter.operator.toUpperCase()),
  );
  const mixesAndWithOr = operators.has('AND') && operators.has('OR');

  return parenthesisChanged && mixesAndWithOr;
};

const defaultFilter: SearchAttributeFilter = {
  id: '',
  attribute: '',
  type: SEARCH_ATTRIBUTE_TYPE.KEYWORD,
  value: '',
  operator: '',
  parenthesis: '',
  conditional: '',
};

export const createFilter = (
  overrides: Partial<SearchAttributeFilter> = {},
): SearchAttributeFilter => ({
  ...defaultFilter,
  id: crypto.randomUUID(),
  ...overrides,
});

const DefaultAttributes: SearchAttributes = {
  ExecutionStatus: SEARCH_ATTRIBUTE_TYPE.KEYWORD,
  StartTime: SEARCH_ATTRIBUTE_TYPE.DATETIME,
  CloseTime: SEARCH_ATTRIBUTE_TYPE.DATETIME,
  WorkflowId: SEARCH_ATTRIBUTE_TYPE.KEYWORD,
  WorkflowType: SEARCH_ATTRIBUTE_TYPE.KEYWORD,
  RunId: SEARCH_ATTRIBUTE_TYPE.KEYWORD,
};

export const toListWorkflowFilters = (
  query: string,
  attributes: SearchAttributes = DefaultAttributes,
): SearchAttributeFilter[] => {
  const { tokens, negatedIndexes, hasUnsupportedNegation } = extractNegations(
    tokenize(query),
    attributes,
  );
  const filters: SearchAttributeFilter[] = [];
  let filter = createFilter();
  let parenthesisDepth = 0;

  if (!query) {
    return [];
  }

  try {
    tokens.forEach((token, index) => {
      const nextToken = getOneAhead(tokens, index);
      const tokenTwoAhead = getTwoAhead(tokens, index);

      if (attributes[token]) {
        filter.attribute = token;
        filter.type = attributes[token];

        if (negatedIndexes.has(index)) {
          filter.negated = true;
        }

        if (isNullConditional(nextToken)) {
          const combinedTokens = `${nextToken} ${tokenTwoAhead}`;
          const value = isNullConditional(combinedTokens)
            ? getThreeAhead(tokens, index)
            : tokenTwoAhead;
          // A literal "null" value is stored as null so downstream isValid()
          // treats the filter as empty; SearchAttributeFilter types value as
          // string, so document that null is an intentional runtime state.
          filter.value = (
            value.toLocaleLowerCase() === 'null' ? null : value
          ) as string;
        } else if (isDatetimeStatement(attributes[token])) {
          const start = tokenTwoAhead;
          const hasValidStartTime = isValidDate(start);

          if (isBetween(nextToken)) {
            const end = tokens[index + 4];
            const hasValidEndTime = isValidDate(end);

            if (hasValidStartTime && hasValidEndTime) {
              filter.value = `BETWEEN "${start}" AND "${end}"`;
              filter.customDate = true;
              filter.conditional = 'BETWEEN';
            } else {
              console.error('Error parsing Datetime field from query');
            }
          } else if (hasValidStartTime) {
            filter.value = start;
          } else {
            console.error('Error parsing Datetime field from query');
          }
        } else if (isBoolStatement(filter.type)) {
          filter.value = tokenTwoAhead;
          filter.conditional = '=';
        } else {
          filter.value = tokenTwoAhead;
        }
      }

      if (!filter.conditional && isConditional(token)) {
        const combinedTokens = `${token} ${nextToken}`;
        if (isNullConditional(combinedTokens)) {
          filter.conditional = combinedTokens;
        } else {
          filter.conditional = token;
        }
      }

      if (isParenthesis(token)) {
        parenthesisDepth += token === '(' ? 1 : -1;
        filter.parenthesis =
          parenthesisDepth > 0 ? '(' : parenthesisDepth < 0 ? ')' : '';
      }

      if (isJoin(token) && !isBetween(getTwoBehind(tokens, index))) {
        filter.operator = token;
        filters.push(filter);
        filter = createFilter();
        parenthesisDepth = 0;
      }

      if (index === tokens.length - 1) {
        filters.push(filter);
        filter = createFilter();
      }
    });

    if (
      hasUnsupportedNegation ||
      changesMeaningWhenCombined(filters) ||
      hasMixedOrGroup(filters)
    ) {
      return filters.map((filter) => ({ ...filter, unsupportedQuery: true }));
    }

    return filters;
  } catch (e) {
    console.error('Error setting filter parameters: ', e);
    return [];
  }
};

export const combineDropdownFilters = (filters: SearchAttributeFilter[]) => {
  const statusFilters = filters.filter(
    (f) => f.attribute === 'ExecutionStatus' && f.value,
  );
  const idFilter = filters.filter(
    (f) => f.attribute === 'WorkflowId' && f.value,
  );
  const typeFilter = filters.filter(
    (f) => f.attribute === 'WorkflowType' && f.value,
  );
  const runIdFilter = filters.filter((f) => f.attribute === 'RunId' && f.value);
  const timeFilter = filters.filter(
    (f) =>
      (f.attribute === 'StartTime' || f.attribute === 'CloseTime') && f.value,
  );

  const activeFilters = [
    statusFilters,
    idFilter,
    runIdFilter,
    typeFilter,
    timeFilter,
  ].filter((f) => f.length);

  activeFilters.forEach((filter, index) => {
    if (filter.length && activeFilters[index + 1]?.length) {
      filter[filter.length - 1].operator = 'AND';
    } else if (filter.length && !activeFilters[index + 1]?.length) {
      filter[filter.length - 1].operator = '';
    }
  });

  return [
    ...statusFilters,
    ...idFilter,
    ...runIdFilter,
    ...typeFilter,
    ...timeFilter,
  ];
};

const isOrOperator = (operator: string | undefined) =>
  operator?.toUpperCase() === 'OR';

export const combineFilters = (filters: SearchAttributeFilter[]) => {
  filters.forEach((filter, index) => {
    const previousFilter = filters[index - 1];
    if (previousFilter && !previousFilter.operator) {
      previousFilter.operator = 'AND';
    }

    const nextFilter = filters[index + 1];
    if (!nextFilter) {
      filter.operator = '';
    }

    const isOr = isOrOperator(filter.operator);
    const followsOr = isOrOperator(previousFilter?.operator);

    if (isOr && nextFilter?.attribute !== filter.attribute) {
      filter.parenthesis = '';
      filter.operator = '';
    } else if (isOr && !followsOr) {
      filter.parenthesis = '(';
    } else if (followsOr && !isOr) {
      filter.parenthesis = ')';
    } else {
      filter.parenthesis = '';
    }
  });
  return filters;
};

export const updateQueryParamsFromFilter = debounce(
  (
    url: ReadonlyURL,
    filters: SearchAttributeFilter[],
    isDropdownFilter = false,
  ) => {
    if (hasUnsupportedQuery(filters)) return;

    const allFilters = isDropdownFilter
      ? combineDropdownFilters(filters)
      : combineFilters(filters);
    const query = toListWorkflowQueryFromFilters(allFilters);
    updateQueryParameters({
      url,
      parameter: 'query',
      value: query,
      allowEmpty: false,
      clearParameters: [currentPageKey],
    });
  },
  300,
);
