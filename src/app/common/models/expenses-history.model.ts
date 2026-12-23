import {ActualExpensesModel} from './actual-expenses.model';
import {ExpenseForDay} from './current-expenses.model';
import {MonthlyExpectedExpensesModel} from './expected-expenses.model';

/** Saved data the history is built from. */
export interface ExpensesHistoryModel {
  /** Oldest first, at most one per month. */
  plans: MonthlyExpectedExpensesModel[];
  actual: ActualExpensesModel;
}

/** How many salary cycles to show, counting back from the current one. */
export type HistoryRange = 3 | 6 | 12;

/** One salary cycle: the balance starts at `earned` and is counted down day by day. */
export interface HistoryCycleModel {
  /** Month (YYYY-MM) the cycle starts in. */
  month: string;
  earned: number;
  expectedSpent: number;
  actualSpent: number;
  days: ExpenseForDay[];
}

export interface HistoryModel {
  /** Oldest first. Empty when no plan has been saved yet. */
  cycles: HistoryCycleModel[];
  /** True when the first saved plan is newer than the start of the range. */
  startsLate: boolean;
}
