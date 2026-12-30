import {TestBed} from '@angular/core/testing';
import {firstValueFrom, of} from 'rxjs';
import {CurrentExpensesService} from './current-expenses.service';
import {ExpensesService} from './expenses.service';
import {CurrenciesService} from '@common/services/currencies';
import {ActualExpensesModel} from '@common/models/actual-expenses.model';
import {CurrenciesModel, getDefaultExpectedExpensesModel} from '@common/models';
import {ExpenseForDay} from '@common/models/current-expenses.model';

// Pins the numbers the UI shows. The redesign must not change any of them.
describe('CurrentExpensesService', () => {
  const actual: ActualExpensesModel = {
    expenses: [
      {date: '2026-10-03', amount: 50, isOverridingExpected: false, comment: 'Taxi'},
      {date: '2026-10-06', amount: 80, isOverridingExpected: true, comment: ''},
      {date: '2026-10-08', amount: -30, isOverridingExpected: false, comment: 'Refund'},
      {date: '2026-10-12', amount: 20, isOverridingExpected: false, comment: ''},
    ],
  };
  const currencies: CurrenciesModel = {currencies: [], defaultCurrency: 'USD'};

  let service: CurrentExpensesService;
  let expensesService: jasmine.SpyObj<ExpensesService>;

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 9, 9, 12, 0, 0));

    expensesService = jasmine.createSpyObj<ExpensesService>('ExpensesService', [
      'getExpectedExpenses$', 'getActualExpenses$', 'addActualExpense$',
    ]);
    expensesService.getExpectedExpenses$.and.returnValue(of(getDefaultExpectedExpensesModel()));
    expensesService.getActualExpenses$.and.returnValue(of(actual));
    expensesService.addActualExpense$.and.returnValue(of(true));

    TestBed.configureTestingModule({
      providers: [
        {provide: ExpensesService, useValue: expensesService},
        {provide: CurrenciesService, useValue: {getCurrencies$: () => of(currencies)}},
      ],
    });
    service = TestBed.inject(CurrentExpensesService);
  });

  afterEach(() => jasmine.clock().uninstall());

  const rows = async () => (await firstValueFrom(service.currentExpenses$)).expenses;
  const row = (list: ExpenseForDay[], date: string) => list.find(r => r.date === date)!;
  const amounts = (r: ExpenseForDay) => [
    r.expectedExpenseAmount, r.actualExpenseAmount, r.expectedAmountLeft, r.actualAmountLeft,
  ];

  it('covers the salary cycle up to the day before the next salary day', async () => {
    const list = await rows();
    expect(list.length).toBe(31);
    expect(list[0].date).toBe('2026-10-01');
    expect(list[30].date).toBe('2026-10-31');
    expect(list[0].dateFormatted).toBe('Oct 01');
    expect(list[0].dayOfWeekFormatted).toBe('Thursday');
  });

  it('computes expected and actual amounts per day', async () => {
    const list = await rows();
    expect(amounts(row(list, '2026-10-01'))).toEqual([100, 100, 6900, 6900]);
    expect(amounts(row(list, '2026-10-03'))).toEqual([100, 150, 6700, 6650]);
    expect(amounts(row(list, '2026-10-06'))).toEqual([100, 80, 6400, 6370]);
    expect(amounts(row(list, '2026-10-08'))).toEqual([100, 70, 6200, 6200]);
    expect(amounts(row(list, '2026-10-09'))).toEqual([100, 100, 6100, 6100]);
    expect(amounts(row(list, '2026-10-10'))).toEqual([300, 300, 5800, 5800]);
    expect(amounts(row(list, '2026-10-12'))).toEqual([100, 120, 5600, 5580]);
    expect(amounts(row(list, '2026-10-31'))).toEqual([100, 100, 3700, 3680]);
  });

  it('counts a one-off expense on the salary day once', async () => {
    const dailyExpenses = [{dayOfMonth: 1, amount: 500, comment: 'Rent'}];
    expensesService.getExpectedExpenses$.and.returnValue(of({...getDefaultExpectedExpensesModel(), dailyExpenses}));
    const list = await rows();
    expect(list.reduce((sum, r) => sum + r.expectedExpenseAmount, 0)).toBe(31 * 100 + 500);
  });

  it('carries comments, weekly amount and flags', async () => {
    const list = await rows();
    const oct3 = row(list, '2026-10-03');
    const oct10 = row(list, '2026-10-10');
    expect(oct3.actualDailyComment).toBe('Taxi');
    expect(oct3.weeklyExpenseAmount).toBe(100);
    expect(oct10.expectedDailyComment).toBe('Some additional expense');
    expect(oct10.isWeekend).toBeTrue();
    expect(row(list, '2026-10-08').isPreviousDay).toBeTrue();
    expect(row(list, '2026-10-09').isToday).toBeTrue();
    expect(row(list, '2026-10-09').isPreviousDay).toBeFalse();
    expect(row(list, '2026-10-12').isWeekend).toBeFalse();
  });

  it('computes month analytics from the last day', async () => {
    const analytics = await firstValueFrom(service.monthAnalytics$);
    expect(analytics).toEqual({expectedAmountLeft: 3700, actualAmountLeft: 3680, diff: 20});
  });

  it('sums spending from the cycle start through today (D1)', async () => {
    // Oct 1-9: expected 9 x 100; actual 100+100+150+100+100+80+100+70+100.
    expect(await firstValueFrom(service.spentSoFar$)).toEqual({
      fromDate: '2026-10-01', expectedSpent: 900, actualSpent: 900, overPlan: 0,
    });
  });

  it('reports overspending since the cycle start (D1)', async () => {
    expensesService.getActualExpenses$.and.returnValue(of({expenses: [
      {date: '2026-10-02', amount: 250, isOverridingExpected: false, comment: ''},
      {date: '2026-10-20', amount: 999, isOverridingExpected: false, comment: 'future, not counted'},
    ]}));
    expect(await firstValueFrom(service.spentSoFar$)).toEqual({
      fromDate: '2026-10-01', expectedSpent: 900, actualSpent: 1150, overPlan: 250,
    });
  });

  it('derives today\'s actual expense from current balances', async () => {
    await firstValueFrom(service.actualizeActualExpenseForToday$({
      money: [{name: 'Card', amount: 5000, currency: 'USD'}, {name: 'Cash', amount: 1000, currency: 'USD'}],
    }));
    expect(expensesService.addActualExpense$).toHaveBeenCalledWith({
      amount: 100, date: '2026-10-09', isOverridingExpected: false, comment: '',
    });
  });

  it('keeps the details of today\'s actual expense when balances are updated', async () => {
    const food = {id: '1', name: 'Food', color: '#111111'};
    expensesService.getActualExpenses$.and.returnValue(of({expenses: [
      {date: '2026-10-09', amount: 40, isOverridingExpected: true, comment: 'Lunch', category: food},
    ]}));
    // Left after today: 7000 - 8 x 100 - 40 = 6160, so 60 more was spent.
    await firstValueFrom(service.actualizeActualExpenseForToday$({
      money: [{name: 'Card', amount: 6100, currency: 'USD'}],
    }));
    expect(expensesService.addActualExpense$).toHaveBeenCalledWith({
      amount: 100, date: '2026-10-09', isOverridingExpected: true, comment: 'Lunch', category: food,
    });
  });

  it('lists the categories of a day once each, with their current name and color', async () => {
    const housing = {id: '1', name: 'Housing', color: '#111111'};
    const fun = {id: '2', name: 'Fun', color: '#222222'};
    const removed = {id: '3', name: 'Removed', color: '#333333'};
    expensesService.getExpectedExpenses$.and.returnValue(of({
      ...getDefaultExpectedExpensesModel(),
      categories: [housing, fun],
      dailyExpenses: [
        {dayOfMonth: 10, amount: 200, comment: 'Rent', category: {...housing, name: 'Old name'}},
        {dayOfMonth: 10, amount: 50, comment: '', category: fun},
        {dayOfMonth: 10, amount: 10, comment: 'Other', category: null},
        {dayOfMonth: 3, amount: 10, comment: '', category: {...removed}},
      ],
    }));
    expensesService.getActualExpenses$.and.returnValue(of({expenses: [
      {date: '2026-10-03', amount: 50, isOverridingExpected: false, comment: '', category: removed},
      {date: '2026-10-10', amount: 50, isOverridingExpected: false, comment: '', category: housing},
    ]}));
    const list = await rows();
    expect(row(list, '2026-10-10').categories).toEqual([housing, fun]);
    expect(row(list, '2026-10-10').expectedDailyComment).toBe('Rent, Other');
    expect(row(list, '2026-10-03').categories).toEqual([removed]);
    expect(row(list, '2026-10-01').categories).toEqual([]);
  });
});
