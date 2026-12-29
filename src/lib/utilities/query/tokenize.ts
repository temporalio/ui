import {
  isBacktick,
  isConditional,
  isEndParenthesis,
  isInConditional,
  isOperator,
  isParenthesis,
  isQuote,
  isSpace,
} from '../is';

type Tokens = string[];

const OPERATOR_CONDITIONALS = new Set(['>=', '<=', '!=', '==']);
const isOperatorConditional = (value: string): boolean =>
  OPERATOR_CONDITIONALS.has(value);

const isNot = (value: unknown): boolean =>
  typeof value === 'string' && value.toLowerCase() === 'not';

export const tokenize = (string: string): Tokens => {
  const tokens: Tokens = [];
  const addBufferToTokens = (): void => {
    if (buffer) {
      tokens.push(buffer);
      buffer = '';
    }
  };

  let buffer = '';
  let cursor = 0;

  const getTokenWithSpaces = (
    breakCondition: (value: unknown) => boolean,
    inclusive = false,
  ) => {
    for (let i = inclusive ? cursor : cursor + 1; i < string.length; i++) {
      const character = string[i];

      if (breakCondition(character)) {
        if (inclusive) buffer += character;
        addBufferToTokens();
        cursor = i + 1;
        return;
      }
      buffer += character;
    }
    cursor++;
  };

  while (cursor < string.length) {
    const character = string[cursor];

    if (isBacktick(character)) {
      const isPotentialStartofAttribute =
        cursor === 0 ||
        (isSpace(string[cursor - 1]) &&
          (isOperator(tokens[tokens.length - 1]) ||
            isNot(tokens[tokens.length - 1]))) ||
        isParenthesis(string[cursor - 1]);
      const hasClosingBacktick = string.slice(cursor + 1).includes(character);

      if (isPotentialStartofAttribute && hasClosingBacktick) {
        addBufferToTokens();
        getTokenWithSpaces(isBacktick);
        continue;
      }
    }

    if (isParenthesis(character)) {
      const prevToken = tokens[tokens.length - 1];
      if (isInConditional(prevToken)) {
        getTokenWithSpaces(isEndParenthesis, true);
        continue;
      } else {
        addBufferToTokens();
        buffer += character;
        addBufferToTokens();
        cursor++;
        continue;
      }
    }

    // Check for conditionals that are two, three or six characters long (e.g. not in)
    const minConditional = string.slice(cursor, cursor + 2);
    const midConditional = string.slice(cursor, cursor + 3);
    const maxConditional = string.slice(cursor, cursor + 6);

    if (
      isConditional(maxConditional) &&
      (cursor + 6 >= string.length ||
        isSpace(string[cursor + 6]) ||
        isQuote(string[cursor + 6]) ||
        isParenthesis(string[cursor + 6]))
    ) {
      buffer += maxConditional;
      addBufferToTokens();
      cursor += 6;
      continue;
    } else if (isConditional(midConditional)) {
      buffer += midConditional;
      addBufferToTokens();
      cursor += 3;
      continue;
    } else if (
      isConditional(minConditional) &&
      (isSpace(string[cursor + 2]) ||
        isQuote(string[cursor + 2]) ||
        isParenthesis(string[cursor + 2]) ||
        isOperatorConditional(minConditional))
    ) {
      // To prevent false positives like "inspect" being a "in" conditional, check for space, quote, or parenthesis after the midConditional.
      // Operator-style conditionals like >=, <=, != never collide with identifiers, so accept them even without a trailing space.
      if (isOperatorConditional(minConditional)) addBufferToTokens();
      buffer += minConditional;
      addBufferToTokens();
      cursor += 2;
      continue;
    } else if (isConditional(character)) {
      addBufferToTokens();
      buffer += character;
      addBufferToTokens();
      cursor++;
      continue;
    }

    if (isQuote(character)) {
      addBufferToTokens();

      const isPotentialStartOfValue =
        isConditional(string[cursor - 1]) ||
        (isSpace(string[cursor - 1]) &&
          isConditional(tokens[tokens.length - 1]));
      const hasClosingQuote = string.slice(cursor + 1).includes(character);
      if (isPotentialStartOfValue && hasClosingQuote) {
        const isClosingQuote = (value: unknown) => value === character;
        getTokenWithSpaces(isClosingQuote);
        continue;
      }
      cursor++;
      continue;
    }

    if (isSpace(character)) {
      addBufferToTokens();
      cursor++;
      continue;
    }

    buffer += character;
    cursor++;
  }

  addBufferToTokens();

  return tokens;
};
