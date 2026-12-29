import { parseISO } from 'date-fns';
import { afterEach } from 'vitest';
import { describe, expect, it, vi } from 'vitest';

import {
  combineDropdownFilters,
  combineFilters,
  toListWorkflowFilters,
} from './to-list-workflow-filters';

const executionStatusQuery = '`ExecutionStatus`="Completed"';
const multipleExecutionStatusQuery =
  '(`ExecutionStatus`="Canceled" OR `ExecutionStatus`="Failed" OR `ExecutionStatus`="Completed")';

const workflowIdQuery = '`WorkflowId`="Hello world"';
const workflowTypeQuery = '`WorkflowType`="World"';
const workflowQuery1 = '`WorkflowId`="Hello world" AND `WorkflowType`="World"';
const startTimeQuery = '`StartTime` > "2022-04-18T17:45:18-06:00"';
const closeTimeQuery = '`CloseTime` > "2022-04-18T17:45:18-06:00"';
const booleanQuery = '`CustomBoolField`=true';
const betweenTimeQuery =
  '`StartTime` BETWEEN "2023-07-28T00:00:00-00:00" AND "2023-07-28T06:00:00-00:00"';
const workflowQuery2 =
  '`WorkflowType`="World" AND `StartTime` > "2022-04-18T17:45:18-06:00"';
const workflowQuery3 =
  '`WorkflowType`="World" AND `StartTime` > "2022-04-18T17:45:18-06:00" AND `ExecutionStatus`="Canceled"';
const workflowQuery4 =
  '(`ExecutionStatus`="Canceled" OR `ExecutionStatus`="Failed" OR `ExecutionStatus`="Completed") AND WorkflowType="World" AND StartTime > "2022-04-18T17:45:18-06:00"';
const customAttributesWithSpacesQuery =
  '`Custom Bool Field`=true AND `Custom Keyword Field`="Hello world"';
const workflowQueryWithSpaces =
  '`WorkflowId`="One and Two" AND `Custom Keyword Field`="Hello = world"';
const prefixQuery = '`WorkflowType` STARTS_WITH "hello"';
const isEmptyQuery = '`WorkflowType` is null';
const isNotEmptyQuery = '`StartTime` IS NOT NULL';
const keywordListQuery = '`CustomKeywordListField`in("Hello", "World")';
const keywordListNotInQuery =
  '`CustomKeywordListField`not in("Hello", "World")';
const notStartsWithQuery = '`WorkflowId` NOT STARTS_WITH "abc"';
const multipleNotStartsWithQuery =
  '`WorkflowType`="Deploy" AND `WorkflowId` NOT STARTS_WITH "first_" AND `WorkflowId` NOT STARTS_WITH "second_"';
const prefixNotInQuery =
  '`WorkflowId`="temporal.canary.cron" AND NOT `ExecutionStatus` IN ("Terminated", "Canceled")';

const attributes = {
  CloseTime: 'Datetime',
  ExecutionStatus: 'Keyword',
  StartTime: 'Datetime',
  WorkflowId: 'Keyword',
  WorkflowType: 'Keyword',
  CustomBoolField: 'Bool',
  'Custom Keyword Field': 'Keyword',
  'Custom Bool Field': 'Bool',
  CustomKeywordListField: 'KeywordList',
  CustomIntField: 'Int',
  CustomDoubleField: 'Double',
};

describe('toListWorkflowFilters', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('should parse a query with values that have spaces', () => {
    const result = toListWorkflowFilters(workflowQueryWithSpaces, attributes);
    const expectedFilters = [
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'One and Two',
      },
      {
        attribute: 'Custom Keyword Field',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Hello = world',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with prefix search', () => {
    const result = toListWorkflowFilters(prefixQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: 'STARTS_WITH',
        operator: '',
        parenthesis: '',
        value: 'hello',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with custom attributes that have spaces', () => {
    const result = toListWorkflowFilters(
      customAttributesWithSpacesQuery,
      attributes,
    );
    const expectedFilters = [
      {
        attribute: 'Custom Bool Field',
        type: 'Bool',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'true',
      },
      {
        attribute: 'Custom Keyword Field',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Hello world',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with an executionStatus', () => {
    const result = toListWorkflowFilters(executionStatusQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Completed',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with multiple executionStatuses', () => {
    const result = toListWorkflowFilters(
      multipleExecutionStatusQuery,
      attributes,
    );
    const expectedFilters = [
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '(',
        value: 'Canceled',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Failed',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: ')',
        value: 'Completed',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a workflowId', () => {
    const result = toListWorkflowFilters(workflowIdQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Hello world',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a workflowType', () => {
    const result = toListWorkflowFilters(workflowTypeQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a workflowId and workflowType', () => {
    const result = toListWorkflowFilters(workflowQuery1, attributes);
    const expectedFilters = [
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Hello world',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a startTime', () => {
    vi.useFakeTimers().setSystemTime(
      parseISO('2022-04-20T17:45:18-06:00').getTime(),
    );
    const result = toListWorkflowFilters(startTimeQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: '>',
        operator: '',
        parenthesis: '',
        value: '2022-04-18T17:45:18-06:00',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a closeTime', () => {
    vi.useFakeTimers().setSystemTime(
      parseISO('2022-04-20T17:45:18-06:00').getTime(),
    );
    const result = toListWorkflowFilters(closeTimeQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'CloseTime',
        type: 'Datetime',
        conditional: '>',
        operator: '',
        parenthesis: '',
        value: '2022-04-18T17:45:18-06:00',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a Bool type', () => {
    const result = toListWorkflowFilters(booleanQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'CustomBoolField',
        type: 'Bool',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'true',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with an unquoted Int value', () => {
    const result = toListWorkflowFilters('`CustomIntField`=1', attributes);
    const expectedFilters = [
      {
        attribute: 'CustomIntField',
        type: 'Int',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: '1',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with an unquoted Double value and a comparison operator', () => {
    const result = toListWorkflowFilters(
      '`CustomDoubleField`>=1.5',
      attributes,
    );
    const expectedFilters = [
      {
        attribute: 'CustomDoubleField',
        type: 'Double',
        conditional: '>=',
        operator: '',
        parenthesis: '',
        value: '1.5',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a KeywordList type', () => {
    const result = toListWorkflowFilters(keywordListQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'CustomKeywordListField',
        type: 'KeywordList',
        conditional: 'in',
        operator: '',
        parenthesis: '',
        value: '("Hello", "World")',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a KeywordList not in conditional', () => {
    const result = toListWorkflowFilters(keywordListNotInQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'CustomKeywordListField',
        type: 'KeywordList',
        conditional: 'not in',
        operator: '',
        parenthesis: '',
        value: '("Hello", "World")',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a KeywordList not in conditional joined to another filter', () => {
    const result = toListWorkflowFilters(
      keywordListNotInQuery + ' AND `WorkflowType`="ExampleWorkflow"',
      attributes,
    );
    const expectedFilters = [
      {
        attribute: 'CustomKeywordListField',
        type: 'KeywordList',
        conditional: 'not in',
        operator: 'AND',
        parenthesis: '',
        value: '("Hello", "World")',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'ExampleWorkflow',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a KeywordList type and other types', () => {
    const result = toListWorkflowFilters(
      keywordListQuery + ' AND ' + workflowQuery4 + ' AND ' + keywordListQuery,
      attributes,
    );
    const expectedFilters = [
      {
        attribute: 'CustomKeywordListField',
        type: 'KeywordList',
        conditional: 'in',
        operator: 'AND',
        parenthesis: '',
        value: '("Hello", "World")',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '(',
        value: 'Canceled',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Failed',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: ')',
        value: 'Completed',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'World',
      },
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: '>',
        operator: 'AND',
        parenthesis: '',
        value: '2022-04-18T17:45:18-06:00',
      },
      {
        attribute: 'CustomKeywordListField',
        type: 'KeywordList',
        conditional: 'in',
        operator: '',
        parenthesis: '',
        value: '("Hello", "World")',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query BETWEEN two times', () => {
    vi.useFakeTimers().setSystemTime(
      parseISO('2022-04-20T17:45:18-06:00').getTime(),
    );
    const result = toListWorkflowFilters(betweenTimeQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: 'BETWEEN',
        operator: '',
        parenthesis: '',
        value:
          'BETWEEN "2023-07-28T00:00:00-00:00" AND "2023-07-28T06:00:00-00:00"',
        customDate: true,
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a workflowType and startTime', () => {
    vi.useFakeTimers().setSystemTime(
      parseISO('2022-04-20T17:45:18-06:00').getTime(),
    );
    const result = toListWorkflowFilters(workflowQuery2, attributes);
    const expectedFilters = [
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'World',
      },
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: '>',
        operator: '',
        parenthesis: '',
        value: '2022-04-18T17:45:18-06:00',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a workflowId and BETWEEN two times', () => {
    vi.useFakeTimers().setSystemTime(
      parseISO('2022-04-20T17:45:18-06:00').getTime(),
    );
    const result = toListWorkflowFilters(
      `${workflowIdQuery} AND ${betweenTimeQuery}`,
      attributes,
    );
    const expectedFilters = [
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Hello world',
      },
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: 'BETWEEN',
        operator: '',
        parenthesis: '',
        value:
          'BETWEEN "2023-07-28T00:00:00-00:00" AND "2023-07-28T06:00:00-00:00"',
        customDate: true,
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with a workflowType and startTime and execution status', () => {
    vi.useFakeTimers().setSystemTime(
      parseISO('2022-04-20T17:45:18-06:00').getTime(),
    );
    const result = toListWorkflowFilters(workflowQuery3, attributes);
    const expectedFilters = [
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'World',
      },
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: '>',
        operator: 'AND',
        parenthesis: '',
        value: '2022-04-18T17:45:18-06:00',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Canceled',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with multiple executionStatuses and workflowType and startTime', () => {
    vi.useFakeTimers().setSystemTime(
      parseISO('2022-04-20T17:45:18-06:00').getTime(),
    );

    const result = toListWorkflowFilters(workflowQuery4, attributes);
    const expectedFilters = [
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '(',
        value: 'Canceled',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Failed',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: ')',
        value: 'Completed',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'World',
      },
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: '>',
        operator: '',
        parenthesis: '',
        value: '2022-04-18T17:45:18-06:00',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should not throw if given an invalid start time', () => {
    expect(() => {
      toListWorkflowFilters('StartTime = "bogus"', attributes);
    }).not.toThrow();
  });

  it('should console error if given an invalid start time', () => {
    const spy = vi.spyOn(console, 'error');
    toListWorkflowFilters('StartTime = "bogus"', attributes);
    expect(spy).toHaveBeenCalled();
  });

  it('should not throw if given an invalid time in a BETWEEN query', () => {
    expect(() => {
      toListWorkflowFilters(
        'StartTime BETWEEN "bogus" AND "2023-07-28T06:00:00-00:00"',
        attributes,
      );
    }).not.toThrow();

    expect(() => {
      toListWorkflowFilters(
        'StartTime BETWEEN "2023-07-28T00:00:00-00:00" AND "bogus"',
        attributes,
      );
    }).not.toThrow();
  });

  it('should console error if given an invalid start time in a BETWEEN query', () => {
    const spy = vi.spyOn(console, 'error');
    toListWorkflowFilters(
      'StartTime BETWEEN "bogus" AND "2023-07-28T06:00:00-00:00"',
      attributes,
    );
    expect(spy).toHaveBeenCalled();
  });

  it('should console error if given an invalid end time in a BETWEEN query', () => {
    const spy = vi.spyOn(console, 'error');
    toListWorkflowFilters(
      'StartTime BETWEEN "2023-07-28T00:00:00-00:00" AND "bogus"',
      attributes,
    );
    expect(spy).toHaveBeenCalled();
  });

  it('should parse a query with NOT STARTS_WITH as a negated filter', () => {
    const result = toListWorkflowFilters(notStartsWithQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: 'STARTS_WITH',
        operator: '',
        parenthesis: '',
        value: 'abc',
        negated: true,
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should cancel out a NOT before the attribute and a NOT before the conditional', () => {
    const result = toListWorkflowFilters(
      'NOT `WorkflowId` NOT STARTS_WITH "x"',
      attributes,
    );

    expect(result).toMatchObject([
      { attribute: 'WorkflowId', conditional: 'STARTS_WITH', value: 'x' },
    ]);
    expect(result[0].negated).toBeUndefined();
    expect(result[0].unsupportedQuery).toBeUndefined();
  });

  it('should parse multiple NOT STARTS_WITH filters joined by AND', () => {
    const result = toListWorkflowFilters(
      multipleNotStartsWithQuery,
      attributes,
    );
    const expectedFilters = [
      {
        attribute: 'WorkflowType',
        conditional: '=',
        operator: 'AND',
        value: 'Deploy',
      },
      {
        attribute: 'WorkflowId',
        conditional: 'STARTS_WITH',
        operator: 'AND',
        value: 'first_',
        negated: true,
      },
      {
        attribute: 'WorkflowId',
        conditional: 'STARTS_WITH',
        operator: '',
        value: 'second_',
        negated: true,
      },
    ];
    expect(result).toMatchObject(expectedFilters);
    expect(result[0].negated).toBeUndefined();
  });

  it('should parse a NOT before a backticked attribute as a negated filter', () => {
    const result = toListWorkflowFilters(prefixNotInQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'WorkflowId',
        conditional: '=',
        operator: 'AND',
        value: 'temporal.canary.cron',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: 'IN',
        operator: '',
        value: '("Terminated", "Canceled")',
        negated: true,
      },
    ];
    expect(result).toMatchObject(expectedFilters);
    expect(result[0].negated).toBeUndefined();
  });

  it('should parse a NOT before an attribute without backticks', () => {
    const result = toListWorkflowFilters(
      'not WorkflowType = "World"',
      attributes,
    );
    const expectedFilters = [
      {
        attribute: 'WorkflowType',
        conditional: '=',
        value: 'World',
        negated: true,
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should flag every filter when NOT applies to a group', () => {
    const result = toListWorkflowFilters(
      '`WorkflowId`="x" AND NOT (`WorkflowType`="a" OR `WorkflowType`="b")',
      attributes,
    );
    const expectedFilters = [
      { attribute: 'WorkflowId', value: 'x', unsupportedQuery: true },
      { attribute: 'WorkflowType', value: 'a', unsupportedQuery: true },
      { attribute: 'WorkflowType', value: 'b', unsupportedQuery: true },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should flag a NOT between an attribute and BETWEEN', () => {
    const result = toListWorkflowFilters(
      '`StartTime` NOT BETWEEN "2024-01-01T00:00:00Z" AND "2024-02-01T00:00:00Z" AND `WorkflowType`="x"',
      attributes,
    );

    expect(result.length).toBeGreaterThan(0);
    expect(result.every((filter) => filter.unsupportedQuery)).toBe(true);
  });

  it('should parse a value containing "not" without flagging the filters', () => {
    const result = toListWorkflowFilters(
      '`WorkflowId` = "do not touch"',
      attributes,
    );

    expect(result).toMatchObject([
      { attribute: 'WorkflowId', conditional: '=', value: 'do not touch' },
    ]);
    expect(result[0].unsupportedQuery).toBeUndefined();
  });

  it.each([
    '(`WorkflowType`="a" OR NOT `WorkflowType`="b" OR `WorkflowType`="c") AND `WorkflowId`="1"',
    '(`ExecutionStatus`="Running" OR `ExecutionStatus`!="Failed")',
    '`WorkflowId`="a" AND NOT(`WorkflowType`="b")',
    '`WorkflowType`="a" OR `WorkflowId`="b"',
    '`WorkflowId`="a" OR `WorkflowId`="b" AND `WorkflowType`="c"',
    '`WorkflowType`="c" AND `WorkflowId`="a" OR `WorkflowId`="b"',
  ])('should flag filters the UI would rebuild differently: %s', (query) => {
    const result = toListWorkflowFilters(query, attributes);

    expect(result.every((filter) => filter.unsupportedQuery)).toBe(true);
  });

  it.each([
    '`ExecutionStatus`="Running" OR `ExecutionStatus`="Completed"',
    '(`ExecutionStatus`="Running" OR `ExecutionStatus`="Completed") AND `WorkflowType`="c"',
    '`WorkflowType`="c" AND (`ExecutionStatus`="Running" OR `ExecutionStatus`="Completed")',
    '(`ExecutionStatus`="Running" or `ExecutionStatus`="Completed") and `WorkflowType`="c"',
    '(`WorkflowType`="c") AND (`ExecutionStatus`="Running" OR `ExecutionStatus`="Completed")',
  ])('should not flag OR groups the UI rebuilds the same way: %s', (query) => {
    const result = toListWorkflowFilters(query, attributes);

    expect(result.some((filter) => filter.unsupportedQuery)).toBe(false);
  });

  it('should drop parentheses around a single filter', () => {
    const result = toListWorkflowFilters(
      '(`WorkflowType`="c") AND (`ExecutionStatus`="Running" OR `ExecutionStatus`="Completed")',
      attributes,
    );

    expect(result.map((filter) => filter.parenthesis)).toEqual(['', '(', ')']);
  });

  it('should parse "not" as a value without flagging the filters', () => {
    const result = toListWorkflowFilters(
      '`WorkflowId`="not" AND `WorkflowType`="NOT"',
      attributes,
    );
    const expectedFilters = [
      { attribute: 'WorkflowId', value: 'not', conditional: '=' },
      { attribute: 'WorkflowType', value: 'NOT', conditional: '=' },
    ];
    expect(result).toMatchObject(expectedFilters);
    expect(result.map((filter) => filter.unsupportedQuery)).toEqual([
      undefined,
      undefined,
    ]);
    expect(result.map((filter) => filter.negated)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it.each([
    notStartsWithQuery,
    multipleNotStartsWithQuery,
    prefixNotInQuery,
    `${isNotEmptyQuery} AND ${keywordListNotInQuery}`,
    workflowQuery4,
    '`WorkflowId` != "not"',
    '`WorkflowId` STARTS_WITH "Not"',
  ])('should not flag filters parsed from %s', (query) => {
    const result = toListWorkflowFilters(query, attributes);
    expect(result.map((filter) => filter.unsupportedQuery)).toEqual(
      result.map(() => undefined),
    );
  });

  it('should not negate IS NOT NULL or NOT IN filters', () => {
    const result = toListWorkflowFilters(
      `${isNotEmptyQuery} AND ${keywordListNotInQuery}`,
      attributes,
    );
    const expectedFilters = [
      { attribute: 'StartTime', conditional: 'IS NOT', value: null },
      {
        attribute: 'CustomKeywordListField',
        conditional: 'not in',
        value: '("Hello", "World")',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
    expect(result.map((filter) => filter.negated)).toEqual([
      undefined,
      undefined,
    ]);
  });
});

describe('combineDropdownFilters', () => {
  it('should combine two filters', () => {
    const filters = [
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Hello',
      },
    ];

    const result = combineDropdownFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Hello',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ]);
  });

  it('should combine two filters with a datetime', () => {
    const filters = [
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: '>',
        operator: '',
        parenthesis: '',
        value: '2022-04-20T17:45:18-06:00',
      },
    ];

    const result = combineDropdownFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'World',
      },
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: '>',
        operator: '',
        parenthesis: '',
        value: '2022-04-20T17:45:18-06:00',
      },
    ]);
  });

  it('should combine three filters', () => {
    const filters = [
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Running',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Hello',
      },
    ];

    const result = combineDropdownFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Running',
      },
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Hello',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ]);
  });

  it('should combine filters with an OR statement', () => {
    const filters = [
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '(',
        value: 'Running',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Canceled',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: ')',
        value: 'Failed',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Hello',
      },
    ];

    const result = combineDropdownFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '(',
        value: 'Running',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Canceled',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: ')',
        value: 'Failed',
      },
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Hello',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ]);
  });
});

describe('combineFilters', () => {
  it('should not add an AND operator if there is no previous filter', () => {
    const filters = [
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ];

    const result = combineFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ]);
  });

  it('should not add an AND operator if there is already an operator', () => {
    const filters = [
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Running',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Canceled',
      },
    ];

    const result = combineFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '(',
        value: 'Running',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: ')',
        value: 'Canceled',
      },
    ]);
  });

  it('should clear the filter operator if there is no following filter', () => {
    const filters = [
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'World',
      },
    ];

    const result = combineFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ]);
  });

  it('should combine two filters', () => {
    const filters = [
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Hello',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ];

    const result = combineFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Hello',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ]);
  });

  it('should combine three filters', () => {
    const filters = [
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Running',
      },
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Hello',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ];

    const result = combineFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Running',
      },
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Hello',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ]);
  });

  it('should combine filters with an OR statement', () => {
    const filters = [
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Running',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Canceled',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Failed',
      },
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Hello',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ];

    const result = combineFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '(',
        value: 'Running',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Canceled',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: ')',
        value: 'Failed',
      },
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Hello',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ]);
  });

  it('should clear parenthesis for filters with an OR statement', () => {
    const filters = [
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Running',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: ')',
        value: 'Canceled',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'Failed',
      },
    ];

    const result = combineFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '(',
        value: 'Running',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '',
        value: 'Canceled',
      },
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: ')',
        value: 'Failed',
      },
    ]);
  });

  it('should clear parenthesis and OR statement if next filter is not the same attribute', () => {
    const filters = [
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'OR',
        parenthesis: '(',
        value: 'Running',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ];

    const result = combineFilters(filters);
    expect(result).toMatchObject([
      {
        attribute: 'ExecutionStatus',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'Running',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'World',
      },
    ]);
  });

  it('should parse a query with IS NULL', () => {
    const result = toListWorkflowFilters(isEmptyQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: 'is',
        operator: '',
        parenthesis: '',
        value: null,
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with IS NOT NULL', () => {
    const result = toListWorkflowFilters(isNotEmptyQuery, attributes);
    const expectedFilters = [
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: 'IS NOT',
        operator: '',
        parenthesis: '',
        value: null,
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with IS NULL and IS NOT NULL', () => {
    const result = toListWorkflowFilters(
      `${isEmptyQuery} AND ${isNotEmptyQuery}`,
      attributes,
    );
    const expectedFilters = [
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: 'is',
        operator: 'AND',
        parenthesis: '',
        value: null,
      },
      {
        attribute: 'StartTime',
        type: 'Datetime',
        conditional: 'IS NOT',
        operator: '',
        parenthesis: '',
        value: null,
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it('should parse a query with "is" and "is not" as a value', () => {
    const result = toListWorkflowFilters(
      '`WorkflowId`="is" AND `WorkflowType`="is not"',
      attributes,
    );
    const expectedFilters = [
      {
        attribute: 'WorkflowId',
        type: 'Keyword',
        conditional: '=',
        operator: 'AND',
        parenthesis: '',
        value: 'is',
      },
      {
        attribute: 'WorkflowType',
        type: 'Keyword',
        conditional: '=',
        operator: '',
        parenthesis: '',
        value: 'is not',
      },
    ];
    expect(result).toMatchObject(expectedFilters);
  });

  it.each([
    ['without spaces', 'CustomBoolField!=true', 'true'],
    ['with spaces', 'CustomBoolField != true', 'true'],
    ['with a quoted value', 'CustomBoolField!="false"', 'false'],
    ['with a backtick name', '`Custom Bool Field`!=true', 'true'],
  ])('should keep != on a boolean filter %s', (_, query, value) => {
    const result = toListWorkflowFilters(query, attributes);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      type: 'Bool',
      conditional: '!=',
      operator: '',
      parenthesis: '',
      value,
    });
  });

  it('should keep != on a negated boolean filter', () => {
    const result = toListWorkflowFilters(
      'NOT CustomBoolField!=true',
      attributes,
    );
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      attribute: 'CustomBoolField',
      type: 'Bool',
      conditional: '!=',
      value: 'true',
      negated: true,
    });
  });
});
