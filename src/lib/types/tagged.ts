declare const tag: unique symbol;

/**
 * A `Base` value the compiler keeps apart from other `Base` values. Create one
 * only in the function that guarantees its format, and cast there.
 *
 * @example
 * type RowId = Tagged<string, 'RowId'>;
 */
export type Tagged<Base, Tag extends string> = Base & {
  readonly [tag]: Tag;
};
