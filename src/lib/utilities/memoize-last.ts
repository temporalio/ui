/**
 * Remembers only the most recent call. Returns the previous result when every
 * argument is identical (`===`) to the previous call's, so it never holds more
 * than one set of inputs alive.
 *
 * Arguments are compared by identity, so pass values that keep their identity
 * while unchanged: cached arrays, store values, or primitives.
 */
export function memoizeLast<Args extends unknown[], Result>(
  compute: (...args: Args) => Result,
): (...args: Args) => Result {
  let lastArgs: Args | undefined;
  let lastResult: Result;

  return (...args: Args): Result => {
    if (lastArgs && isSameArguments(lastArgs, args)) {
      return lastResult;
    }
    lastResult = compute(...args);
    lastArgs = args;
    return lastResult;
  };
}

function isSameArguments(previous: unknown[], next: unknown[]): boolean {
  if (previous.length !== next.length) {
    return false;
  }
  for (let i = 0; i < next.length; i++) {
    if (previous[i] !== next[i]) {
      return false;
    }
  }
  return true;
}
