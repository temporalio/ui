/** Caches only the last call, comparing arguments with `===`. */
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
