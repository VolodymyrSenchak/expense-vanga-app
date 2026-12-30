import {Category} from './category.model';

/** What the plan adds up to over one salary cycle. */
export interface PlanTotalsModel {
  /** First and last day counted. */
  start: Date;
  end: Date;
  /** Usual-week and one-off expenses together. */
  total: number;
  weekly: number;
  /** One-off expenses per category, largest first. Those without a category come last, as `null`. */
  byCategory: CategoryTotal[];
}

export interface CategoryTotal {
  category: Category | null;
  amount: number;
}
