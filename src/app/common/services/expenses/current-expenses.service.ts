import {Injectable} from '@angular/core';
import {ExpensesService} from './expenses.service';
import {BehaviorSubject, combineLatest, map, Observable, of, shareReplay, switchMap} from 'rxjs';
import {CurrentExpensesModel, ExpenseForDay} from '../../models/current-expenses.model';
import {
  CurrenciesModel,
  CurrencyModel,
  CurrentMoneyAmountModel,
  ExpectedExpensesModel,
  MonthAnalyticsModel,
  SpentSoFarModel
} from '../../models';
import {ActualExpenseModel, ActualExpensesModel} from '../../models/actual-expenses.model';
import {DATE_UTILS} from '../../utils/date.utils';
import {resolveCategory} from '../../utils/category.utils';
import {CurrenciesService} from '@common/services/currencies';

@Injectable({providedIn: 'root'})
export class CurrentExpensesService {
  constructor(
    private readonly expensesService: ExpensesService,
    private readonly currenciesService: CurrenciesService
  ) {}

  private readonly expensesLoadSub = new BehaviorSubject<boolean>(true);
  readonly currentExpenses$ = this.expensesLoadSub.pipe(
    switchMap(() => this.getCurrentExpenses$(new Date())),
    shareReplay({bufferSize: 1, refCount: true}),
  );

  readonly monthAnalytics$ = this.currentExpenses$.pipe(map((exp) => this.getMonthAnalytics(exp)));

  readonly spentSoFar$ = this.currentExpenses$.pipe(map((exp) => this.getSpentSoFar(exp)));

  readonly defaultCurrency$ = this.expensesLoadSub.pipe(
    switchMap(() => this.currenciesService.getCurrencies$()),
    map(c => c.defaultCurrency),
    shareReplay({bufferSize: 1, refCount: true}),
  );

  reloadExpenses(): void {
    this.expensesLoadSub.next(true);
  }

  actualizeActualExpenseForToday$(currentMoney: CurrentMoneyAmountModel): Observable<boolean> {
    return combineLatest([
      this.getCurrentExpenses$(new Date()),
      this.currenciesService.getCurrencies$(),
    ]).pipe(
      map(([currentExpenses, { currencies, defaultCurrency }]) => (
        this.calculateActualExpenseForToday(currentExpenses, defaultCurrency, currencies, currentMoney)
      )),
      switchMap(actualExpenseForToday => actualExpenseForToday
        ? this.expensesService.addActualExpense$(actualExpenseForToday)
        : of(true)
      )
    );
  }

  private calculateActualExpenseForToday(
    currentExpenses: CurrentExpensesModel,
    mainCurrency: string,
    currencies: CurrencyModel[],
    currentMoney: CurrentMoneyAmountModel
  ): ActualExpenseModel | null {
    const today = new Date();
    const currentExpenseForToday = currentExpenses.expenses.find(e => DATE_UTILS.isSame(e.date, today));
    const moneyInMainCurrency = currentMoney.money.map(e => this.calculateInMainCurrency(e, mainCurrency, currencies));
    const totalMoney = moneyInMainCurrency.reduce((sum, amount) => sum + amount, 0);
    const currentExpenseForTodayAmount = currentExpenseForToday?.actualAmountLeft || 0;

    if (totalMoney !== currentExpenseForTodayAmount) {
      const difference = currentExpenseForTodayAmount - totalMoney;
      const existing = currentExpenseForToday?.actualExpense;
      return {
        isOverridingExpected: false,
        comment: '',
        ...existing,
        amount: difference + (existing?.amount || 0),
        date: DATE_UTILS.format(today, 'date'),
      };
    }

    return null;
  }

  private getCurrentExpenses$(forDate: Date): Observable<CurrentExpensesModel> {
    return combineLatest([
      this.expensesService.getExpectedExpenses$(),
      this.expensesService.getActualExpenses$(),
      this.currenciesService.getCurrencies$(),
    ]).pipe(
      map(([expected, actual, currencyModel]) => this.buildCurrentExpenses(forDate, expected, actual, currencyModel))
    )
  }

  private buildCurrentExpenses(
    forDate: Date,
    expectedExpenses: ExpectedExpensesModel,
    actualExpenses: ActualExpensesModel,
    currency: CurrenciesModel
  ): CurrentExpensesModel {
    const dates = this.getDatesBetweenSalary(forDate, expectedExpenses.salaryDayOfMonth);
    return this.buildExpensesForDates(dates, forDate, expectedExpenses, actualExpenses, currency);
  }

  /**
   * Day-by-day balance over `dates`, starting from the plan's full earnings.
   * `today` only sets the isToday and isPreviousDay flags.
   */
  buildExpensesForDates(
    dates: Date[],
    today: Date,
    expectedExpenses: ExpectedExpensesModel,
    actualExpenses: ActualExpensesModel,
    currency: CurrenciesModel
  ): CurrentExpensesModel {
    const expensesForDay: ExpenseForDay[] = [];
    const mainEarning = this.calculateMainEarning(expectedExpenses, currency);
    const planCategories = expectedExpenses.categories ?? [];
    let expectedAmountLeft = mainEarning;
    let actualAmountLeft = mainEarning;

    for (const date of dates) {
      const actualExpense = actualExpenses.expenses.find(d => DATE_UTILS.isSame(d.date, date));
      const weeklyExpectedExpense = expectedExpenses.weeklyExpenses.find(w => DATE_UTILS.isDayOfWeek(date, w.dayOfWeek));
      const dailyExpectedExpenses = expectedExpenses.dailyExpenses.filter(w => w.dayOfMonth === date.getDate());
      const dailyExpenseAmount = dailyExpectedExpenses.reduce((sum, e) => sum + e.amount, 0);
      const dailyExpenseComment = dailyExpectedExpenses.map(e => e.comment).filter(Boolean).join(', ') || undefined;
      const dayCategories = [...dailyExpectedExpenses, actualExpense]
        .map(e => resolveCategory(e?.category, planCategories))
        .filter(c => c !== null);
      const weeklyExpenseAmount = ((weeklyExpectedExpense?.amount ?? 0) * (expectedExpenses.weeklyExpenseCoefficient ?? 1));
      const expectedExpense = weeklyExpenseAmount + dailyExpenseAmount;

      const actualExpenseAmount = !actualExpense
        ? expectedExpense
        : actualExpense.isOverridingExpected ? actualExpense.amount : actualExpense.amount + expectedExpense;

      expectedAmountLeft = expectedAmountLeft - expectedExpense;
      actualAmountLeft = actualAmountLeft - actualExpenseAmount;

      expensesForDay.push({
        date: DATE_UTILS.format(date, 'date'),
        dateFormatted: DATE_UTILS.format(date, 'month-day'),
        dayOfWeekFormatted: DATE_UTILS.format(date, 'day-of-week'),
        actualExpenseAmount,
        expectedExpenseAmount: expectedExpense,
        expectedDailyComment: dailyExpenseComment,
        actualDailyComment: actualExpense?.comment,
        categories: [...new Map(dayCategories.map(c => [c.id, c])).values()],
        expectedAmountLeft,
        actualAmountLeft,
        actualExpense: actualExpense,
        isWeekend: date.getDay() === 0 || date.getDay() === 6,
        isPreviousDay: DATE_UTILS.isBefore(date, today),
        isToday: DATE_UTILS.isSame(date, today),
        weeklyExpenseAmount,
      });
    }

    return {expenses: expensesForDay};
  }

  private getDatesBetweenSalary(date: Date, salaryDay: number): Date[] {
    const dates: Date[] = [];
    date = date.getDate() < salaryDay ? DATE_UTILS.add(date, -1, 'month') : date;
    let current = new Date(date.getFullYear(), date.getMonth(), salaryDay);
    dates.push(current);

    do {
      current = DATE_UTILS.add(current, 1, 'day');
      dates.push(current);
    } while (current.getDate() !== salaryDay);

    return dates;
  }

  calculateMainEarning(expectedExpenses: ExpectedExpensesModel, currency: CurrenciesModel): number {
    const currencies = currency.currencies || [];
    const earnings = expectedExpenses.earnings;
    if (!earnings) {
      return expectedExpenses.mainEarning || 0;
    }
    const earningsInMainCurrency = earnings.map(e => (
      this.calculateInMainCurrency(e, currency.defaultCurrency, currencies)
    ));
    return earningsInMainCurrency.reduce((sum, amount) => sum + amount, 0);
  }

  private calculateInMainCurrency(
    val: { amount: number; currency: string; },
    mainCurrency: string,
    currencies: CurrencyModel[]
  ): number {
    if (val.currency === mainCurrency) return val.amount;
    const rate = currencies.find(c => c.from === val.currency && c.to === mainCurrency)?.rate;
    return rate ? val.amount * rate : val.amount;
  }

  private getMonthAnalytics(currentExpenses: CurrentExpensesModel): MonthAnalyticsModel {
    const expenses = currentExpenses?.expenses ?? [];
    const lastDayExpense = expenses[expenses.length - 1];
    const {expectedAmountLeft, actualAmountLeft} = lastDayExpense;
    return {
      expectedAmountLeft,
      actualAmountLeft,
      diff: expectedAmountLeft - actualAmountLeft,
    };
  }

  private getSpentSoFar(currentExpenses: CurrentExpensesModel): SpentSoFarModel {
    const expenses = currentExpenses?.expenses ?? [];
    const tillToday = expenses.filter(e => e.isPreviousDay || e.isToday);
    const expectedSpent = tillToday.reduce((sum, e) => sum + e.expectedExpenseAmount, 0);
    const actualSpent = tillToday.reduce((sum, e) => sum + e.actualExpenseAmount, 0);
    return {
      fromDate: expenses[0]?.date ?? '',
      expectedSpent,
      actualSpent,
      overPlan: actualSpent - expectedSpent,
    };
  }
}
