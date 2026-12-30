import {Category} from './category.model';

export interface ActualExpensesModel {
  expenses: ActualExpenseModel[];
}

export interface ActualExpenseModel {
  date: string;
  amount: number;
  isOverridingExpected: boolean;
  comment: string;
  /** A copy of the category from when the expense was saved; show it through `resolveCategory`. */
  category?: Category | null;
}

export const getDefaultActualExpensesModel = (): ActualExpensesModel => {
  return { expenses: [] };
}
