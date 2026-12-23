import {inject, Injectable} from '@angular/core';
import {combineLatest, map, Observable} from 'rxjs';
import {CurrenciesModel} from '../../models';
import {
  ExpensesHistoryModel,
  HistoryCycleModel,
  HistoryModel,
  HistoryRange
} from '../../models/expenses-history.model';
import {CurrenciesService} from '@common/services/currencies';
import {DATE_UTILS} from '../../utils/date.utils';
import {CycleSpan, getCycleSpans, getRangeStartMonth} from '../../utils/history.utils';
import {CurrentExpensesService} from './current-expenses.service';
import {ExpensesService} from './expenses.service';

/** Builds the balance the way Forecast does, but over several past salary cycles, through today. */
@Injectable({providedIn: 'root'})
export class ExpensesHistoryService {
  private readonly expensesService = inject(ExpensesService);
  private readonly currentExpensesService = inject(CurrentExpensesService);
  private readonly currenciesService = inject(CurrenciesService);

  getHistory$(range: HistoryRange): Observable<HistoryModel & {currency: string}> {
    const today = new Date();
    return combineLatest([
      this.expensesService.getExpensesHistory$(getRangeStartMonth(range, today)),
      this.currenciesService.getCurrencies$(),
    ]).pipe(
      map(([data, currencies]) => ({
        ...this.buildHistory(data, currencies, range, today),
        currency: currencies.defaultCurrency,
      })),
    );
  }

  private buildHistory(
    data: ExpensesHistoryModel,
    currencies: CurrenciesModel,
    range: HistoryRange,
    today: Date,
  ): HistoryModel {
    const cycles = getCycleSpans(data.plans, range, today)
      .map(span => this.buildCycle(span, data, currencies, today));
    return {cycles, startsLate: cycles.length > 0 && cycles.length < range};
  }

  private buildCycle(
    {month, start, end, plan}: CycleSpan,
    data: ExpensesHistoryModel,
    currencies: CurrenciesModel,
    today: Date,
  ): HistoryCycleModel {
    const dates: Date[] = [];
    for (let date = start; !DATE_UTILS.isBefore(end, date); date = DATE_UTILS.add(date, 1, 'day')) {
      dates.push(date);
    }

    // The builder searches the whole list for every day, so give it only this cycle's expenses.
    const [from, to] = [DATE_UTILS.format(start, 'date'), DATE_UTILS.format(end, 'date')];
    const expenses = data.actual.expenses.filter(e => {
      const date = DATE_UTILS.format(e.date, 'date');
      return date >= from && date <= to;
    });

    const days = this.currentExpensesService
      .buildExpensesForDates(dates, today, plan.payload, {expenses}, currencies).expenses;
    return {
      month,
      earned: this.currentExpensesService.calculateMainEarning(plan.payload, currencies),
      expectedSpent: days.reduce((sum, d) => sum + d.expectedExpenseAmount, 0),
      actualSpent: days.reduce((sum, d) => sum + d.actualExpenseAmount, 0),
      days,
    };
  }
}
