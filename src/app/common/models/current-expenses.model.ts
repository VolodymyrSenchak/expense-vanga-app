import {ActualExpenseModel} from '@common/models/actual-expenses.model';
import {Category} from '@common/models/category.model';

export interface CurrentExpensesModel {
  expenses: ExpenseForDay[];
}

export interface ExpenseForDay {
  date: string;
  dateFormatted: string;
  dayOfWeekFormatted: string;
  expectedExpenseAmount: number;
  actualExpenseAmount: number;
  expectedAmountLeft: number;
  actualAmountLeft: number;
  expectedDailyComment?: string;
  actualDailyComment?: string;
  /** Categories of the day's one-off and actual expenses, each once. */
  categories: Category[];
  isWeekend: boolean;
  actualExpense: ActualExpenseModel | undefined;
  weeklyExpenseAmount: number;
  isPreviousDay: boolean;
  isToday: boolean;
}
