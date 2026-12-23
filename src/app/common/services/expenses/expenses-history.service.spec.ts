import {TestBed} from '@angular/core/testing';
import {firstValueFrom, of} from 'rxjs';
import {CurrenciesService} from '@common/services/currencies';
import {getDefaultExpectedExpensesModel, MonthlyExpectedExpensesModel} from '@common/models';
import {ActualExpenseModel} from '@common/models/actual-expenses.model';
import {HistoryRange} from '@common/models/expenses-history.model';
import {ExpensesHistoryService} from './expenses-history.service';
import {ExpensesService} from './expenses.service';

describe('ExpensesHistoryService', () => {
  // The sample plan spends 100 a day, plus 200 on the 10th.
  const plan = (effectiveMonth: string, salaryDayOfMonth: number, amount: number): MonthlyExpectedExpensesModel => ({
    effectiveMonth,
    payload: {
      ...getDefaultExpectedExpensesModel(),
      salaryDayOfMonth,
      earnings: [{name: 'Salary', amount, currency: 'PLN'}],
    },
  });
  const expense = (date: string, amount: number, isOverridingExpected = false): ActualExpenseModel =>
    ({date, amount, isOverridingExpected, comment: ''});

  let expensesService: jasmine.SpyObj<ExpensesService>;

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 23, 12));
    expensesService = jasmine.createSpyObj<ExpensesService>('ExpensesService', ['getExpensesHistory$']);
    TestBed.configureTestingModule({
      providers: [
        {provide: ExpensesService, useValue: expensesService},
        {
          provide: CurrenciesService,
          useValue: {getCurrencies$: () => of({currencies: [{from: 'EUR', to: 'PLN', rate: 4}], defaultCurrency: 'PLN'})},
        },
      ],
    });
  });

  afterEach(() => jasmine.clock().uninstall());

  const load = (plans: MonthlyExpectedExpensesModel[], expenses: ActualExpenseModel[] = [], range: HistoryRange = 3) => {
    expensesService.getExpensesHistory$.and.returnValue(of({plans, actual: {expenses}}));
    return firstValueFrom(TestBed.inject(ExpensesHistoryService).getHistory$(range));
  };

  it('resets the balance to the new plan on its salary day (October 22000 / November 20500)', async () => {
    const {cycles, startsLate, currency} = await load(
      [plan('2026-10', 14, 22000), plan('2026-11', 12, 20500)],
      [expense('2026-10-01', 999), expense('2026-10-20', 50), expense('2026-11-11', 500, true), expense('2026-11-12', 30)],
    );
    const days = cycles.flatMap(c => c.days);
    const left = (date: string) => {
      const day = days.find(d => d.date === date)!;
      return [day.expectedAmountLeft, day.actualAmountLeft];
    };

    expect(currency).toBe('PLN');
    expect(startsLate).toBeFalse();
    expect(days[0].date).toBe('2026-10-14');
    expect(left('2026-10-14')).toEqual([21900, 21900]);
    expect(left('2026-10-20')).toEqual([21300, 21250]);
    // 29 days of 100, plus 200 on November 10; actual is 50 + 400 more.
    expect(left('2026-11-11')).toEqual([18900, 18450]);
    expect(left('2026-11-12')).toEqual([20400, 20370]);
    // December has no plan of its own, so November's is used again.
    expect(left('2026-12-12')).toEqual([20400, 20400]);
    expect(days.at(-1)!.date).toBe('2026-12-23');
    expect(days.at(-1)!.isToday).toBeTrue();
    expect(new Set(days.map(d => d.date)).size).toBe(days.length);
  });

  it('sums each cycle, with earnings in the main currency', async () => {
    const december = plan('2026-12', 21, 1000);
    december.payload.earnings.push({name: 'Side job', amount: 100, currency: 'EUR'});
    const {cycles, startsLate} = await load([december], [expense('2026-12-22', -40)]);
    expect(startsLate).toBeTrue();
    expect(cycles.map(({earned, expectedSpent, actualSpent}) => [earned, expectedSpent, actualSpent]))
      .toEqual([[1400, 300, 260]]);
  });

  it('returns no cycles without a saved plan', async () => {
    const {cycles, startsLate} = await load([], [expense('2026-12-22', 40)]);
    expect(cycles).toEqual([]);
    expect(startsLate).toBeFalse();
  });

  it('asks for plans from the start of the range', async () => {
    await load([], [], 12);
    expect(expensesService.getExpensesHistory$).toHaveBeenCalledOnceWith('2025-12');
  });
});
