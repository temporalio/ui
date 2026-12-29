// One cold `pnpm` + esno start that loads the catalog modules and Prettier
// takes 1.6 to 3.3 s on an idle machine. A loaded CI runner during the full
// suite is several times slower: four starts have passed 30 s there.
export const catalogProcessBudgetMs = 15_000;

export const catalogProcessTimeoutMs = (processCount: number) =>
  processCount * catalogProcessBudgetMs;
