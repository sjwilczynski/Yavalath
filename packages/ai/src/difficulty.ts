export type Difficulty = "casual" | "skilled" | "expert";

export interface DifficultyConfig {
  maxDepth: number;
  timeBudgetMs: number;
  useTT: boolean;
  blunderRate: number;
  /** skilled/expert: never allow an avoidable opponent mate-in-1 */
  guaranteeBlock: boolean;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  casual: {
    maxDepth: 2,
    timeBudgetMs: 150,
    useTT: false,
    blunderRate: 0.35,
    guaranteeBlock: false,
  },
  skilled: {
    maxDepth: 4,
    timeBudgetMs: 500,
    useTT: true,
    blunderRate: 0.05,
    guaranteeBlock: true,
  },
  expert: {
    maxDepth: 8,
    timeBudgetMs: 1200,
    useTT: true,
    blunderRate: 0,
    guaranteeBlock: true,
  },
};
