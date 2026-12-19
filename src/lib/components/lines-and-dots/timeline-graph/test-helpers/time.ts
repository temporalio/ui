export const T0 = Date.UTC(2024, 0, 1);

export const iso = (offsetMs: number): string =>
  new Date(T0 + offsetMs).toISOString();
