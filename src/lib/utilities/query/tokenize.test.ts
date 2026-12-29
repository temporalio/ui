import { describe, expect, it } from 'vitest';

import { tokenize } from './tokenize';

const executionStatusQuery = '`ExecutionStatus`="Completed"';
const startTimeQuery = '`StartTime` > "2022-04-18T17:45:18-06:00"';
const workflowQuery = '`WorkflowId`="Hello" and `WorkflowType`="World"';
const customAttributesWithSpacesQuery =
  '(`ExecutionStatus`="Running" OR `ExecutionStatus`="TimedOut") AND `Custom Key Word`="Hello there" AND `WorkflowId`="some workflow" AND `Custom Boolean`=true';
const combinedQuery =
  '`WorkflowId`="Hello" and `WorkflowType`="World" and `StartTime` BETWEEN "2022-04-18T18:09:49-06:00" AND "2022-04-20T18:09:49-06:00"';
const valuesWithSpacesQuery =
  '`Custom Key Word`="Hello there world" AND `WorkflowId`="one and two = three" OR `WorkflowType`="example=\'one\'"';
const startsWithQuery = '`WorkflowType` STARTS_WITH "Hello"';

describe('tokenize', () => {
  it('should eliminate spaces', () => {
    const query = 'one and two';

    expect(tokenize(query)).toEqual(['one', 'and', 'two']);
  });

  it('should respect "=" signs', () => {
    const query = 'one = 1';

    expect(tokenize(query)).toEqual(['one', '=', '1']);
  });

  it('should ignore quotes', () => {
    const query = 'one = "1" and two = \'2\'';

    expect(tokenize(query)).toEqual(['one', '=', '1', 'and', 'two', '=', '2']);
  });

  it('should tokenize the executionStatusQuery', () => {
    const query = executionStatusQuery;

    expect(tokenize(query)).toEqual(['ExecutionStatus', '=', 'Completed']);
  });

  it('should tokenize the startTimeQuery', () => {
    const query = startTimeQuery;

    expect(tokenize(query)).toEqual([
      'StartTime',
      '>',
      '2022-04-18T17:45:18-06:00',
    ]);
  });

  it('should tokenize the workflowQuery', () => {
    const query = workflowQuery;

    expect(tokenize(query)).toEqual([
      'WorkflowId',
      '=',
      'Hello',
      'and',
      'WorkflowType',
      '=',
      'World',
    ]);
  });

  it('should tokenize the not equal to conditional', () => {
    const result = [
      'WorkflowId',
      '=',
      'Hello',
      'and',
      'WorkflowType',
      '!=',
      'World',
    ];
    let query = '`WorkflowId`="Hello" and `WorkflowType`!="World"';
    expect(tokenize(query)).toEqual(result);
    query = '`WorkflowId` = "Hello" and `WorkflowType` != "World"';
    expect(tokenize(query)).toEqual(result);
  });

  it.each(['!=', '>=', '<=', '=='])(
    'should tokenize %s without spaces around it',
    (operator) => {
      const result = [
        'HistoryLength',
        operator,
        '10',
        'AND',
        'RunId',
        '=',
        'a',
      ];
      let query = `HistoryLength${operator}10 AND RunId="a"`;
      expect(tokenize(query)).toEqual(result);
      query = `HistoryLength${operator} 10 AND RunId="a"`;
      expect(tokenize(query)).toEqual(result);
      query = `HistoryLength ${operator} 10 AND RunId="a"`;
      expect(tokenize(query)).toEqual(result);
    },
  );

  it('should keep a quoted value together after an operator without a leading space', () => {
    const result = ['WorkflowType', '!=', 'Hello >= World'];
    let query = 'WorkflowType!="Hello >= World"';
    expect(tokenize(query)).toEqual(result);
    query = 'WorkflowType!= "Hello >= World"';
    expect(tokenize(query)).toEqual(result);
  });

  it('should tokenize the customAttributesWithSpacesQuery', () => {
    const query = customAttributesWithSpacesQuery;

    expect(tokenize(query)).toEqual([
      '(',
      'ExecutionStatus',
      '=',
      'Running',
      'OR',
      'ExecutionStatus',
      '=',
      'TimedOut',
      ')',
      'AND',
      'Custom Key Word',
      '=',
      'Hello there',
      'AND',
      'WorkflowId',
      '=',
      'some workflow',
      'AND',
      'Custom Boolean',
      '=',
      'true',
    ]);
  });

  it('should tokenize KeywordList queries', () => {
    const keywordListInQuery = '`CustomKeywordListField`in("Hello", "World")';
    const keywordListNotInQuery =
      '`CustomKeywordListField`not in("Hello", "World")';

    expect(tokenize(keywordListInQuery)).toEqual([
      'CustomKeywordListField',
      'in',
      '("Hello", "World")',
    ]);
    expect(tokenize(keywordListNotInQuery)).toEqual([
      'CustomKeywordListField',
      'not in',
      '("Hello", "World")',
    ]);
  });

  it('should tokenize with "`" not used in custom attributes with spaces', () => {
    expect(tokenize('one = "one `"')).toEqual(['one', '=', 'one `']);
    expect(tokenize('one = "one `1`"')).toEqual(['one', '=', 'one `1`']);
    expect(tokenize('one = "`one"')).toEqual(['one', '=', '`one']);
    expect(tokenize('one = 1 `')).toEqual(['one', '=', '1', '`']);
    expect(tokenize('`one = 1')).toEqual(['`one', '=', '1']);
    expect(tokenize('one = `1')).toEqual(['one', '=', '`1']);
  });

  it('should keep a quoted value with spaces whole when a space follows the conditional', () => {
    expect(tokenize('`WorkflowId` = "do not touch"')).toEqual([
      'WorkflowId',
      '=',
      'do not touch',
    ]);
    expect(tokenize('`WorkflowId` STARTS_WITH "a b"')).toEqual([
      'WorkflowId',
      'STARTS_WITH',
      'a b',
    ]);
  });

  it('should tokenize the valueWithSpacesQuery', () => {
    const query = valuesWithSpacesQuery;

    expect(tokenize(query)).toEqual([
      'Custom Key Word',
      '=',
      'Hello there world',
      'AND',
      'WorkflowId',
      '=',
      'one and two = three',
      'OR',
      'WorkflowType',
      '=',
      "example='one'",
    ]);
  });

  it('should tokenize the combinedQuery', () => {
    const query = combinedQuery;

    expect(tokenize(query)).toEqual([
      'WorkflowId',
      '=',
      'Hello',
      'and',
      'WorkflowType',
      '=',
      'World',
      'and',
      'StartTime',
      'BETWEEN',
      '2022-04-18T18:09:49-06:00',
      'AND',
      '2022-04-20T18:09:49-06:00',
    ]);
  });

  it('should tokenize the startsWithQuery', () => {
    const query = startsWithQuery;

    expect(tokenize(query)).toEqual(['WorkflowType', 'STARTS_WITH', 'Hello']);
  });

  it('should tokenize the startsWithQuery without spaces', () => {
    const query = '`WorkflowType`STARTS_WITH"Hello"';

    expect(tokenize(query)).toEqual(['WorkflowType', 'STARTS_WITH', 'Hello']);
  });

  it('should tokenize the startsWithInQuery for values with IN conditional in them', () => {
    const query = '`WorkflowType` STARTS_WITH "Inspect"';

    expect(tokenize(query)).toEqual(['WorkflowType', 'STARTS_WITH', 'Inspect']);
  });

  it('should tokenize the startsWithInQuery for values with IS conditional in them', () => {
    const query = '`WorkflowType` STARTS_WITH "issue"';

    expect(tokenize(query)).toEqual(['WorkflowType', 'STARTS_WITH', 'issue']);
  });

  it('should tokenize the startsWithInQuery for values with JOIN conditional in them', () => {
    const query = '`WorkflowType` STARTS_WITH "Joiner"';

    expect(tokenize(query)).toEqual(['WorkflowType', 'STARTS_WITH', 'Joiner']);
  });

  it('should tokenize a NOT STARTS_WITH query', () => {
    const query = '`WorkflowId` NOT STARTS_WITH "abc"';

    expect(tokenize(query)).toEqual([
      'WorkflowId',
      'NOT',
      'STARTS_WITH',
      'abc',
    ]);
  });

  it('should tokenize a backticked attribute after a NOT', () => {
    const query =
      '`WorkflowId`="abc" AND NOT `ExecutionStatus` IN ("Terminated", "Canceled")';

    expect(tokenize(query)).toEqual([
      'WorkflowId',
      '=',
      'abc',
      'AND',
      'NOT',
      'ExecutionStatus',
      'IN',
      '("Terminated", "Canceled")',
    ]);
  });

  it('should split NOT from a parenthesis that follows it', () => {
    expect(tokenize('`WorkflowId`="a" AND NOT(`WorkflowType`="b")')).toEqual([
      'WorkflowId',
      '=',
      'a',
      'AND',
      'NOT',
      '(',
      'WorkflowType',
      '=',
      'b',
      ')',
    ]);
  });

  it('should not tokenize "not in" at the start of an attribute name', () => {
    expect(tokenize('NOT InvoiceId = 1')).toEqual([
      'NOT',
      'InvoiceId',
      '=',
      '1',
    ]);
  });
});
