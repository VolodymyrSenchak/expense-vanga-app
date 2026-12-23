import {TestBed} from '@angular/core/testing';
import {MatSnackBar} from '@angular/material/snack-bar';
import {firstValueFrom, of} from 'rxjs';
import {AuthStore} from '@common/services/auth.local-store';
import {ExpectedExpensesModel, getDefaultExpectedExpensesModel} from '@common/models';
import {ExpensesApiProvider} from './expenses-api-provider.service';
import {ExpensesService} from './expenses.service';

describe('ExpensesService plan history', () => {
  const KEYS = ['expected-expenses', 'expected-expenses-history', 'actual-expenses'];
  const plan = (amount: number, salaryDayOfMonth = 14): ExpectedExpensesModel => ({
    ...getDefaultExpectedExpensesModel(),
    salaryDayOfMonth,
    earnings: [{name: 'Salary', amount, currency: 'PLN'}],
  });
  const storedHistory = () => JSON.parse(localStorage.getItem('expected-expenses-history') ?? 'null');

  let loggedIn: boolean;
  let api: jasmine.SpyObj<ExpensesApiProvider>;
  let service: ExpensesService;

  beforeEach(() => {
    KEYS.forEach(key => localStorage.removeItem(key));
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 10, 20, 12));
    loggedIn = false;
    api = jasmine.createSpyObj<ExpensesApiProvider>('ExpensesApiProvider', [
      'getExpectedExpenses$', 'getExpectedExpensesHistory$', 'getActualExpenses$', 'saveExpectedExpenses$',
    ]);
    api.getActualExpenses$.and.returnValue(of({expenses: []}));
    api.saveExpectedExpenses$.and.returnValue(of(true));
    TestBed.configureTestingModule({
      providers: [
        {provide: AuthStore, useValue: {getSession: () => loggedIn ? {access_token: 'test'} : null}},
        {provide: ExpensesApiProvider, useValue: api},
        {provide: MatSnackBar, useValue: {open: () => undefined}},
      ],
    });
    service = TestBed.inject(ExpensesService);
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    KEYS.forEach(key => localStorage.removeItem(key));
  });

  it('keeps one local plan per month and still stores the latest one as before', async () => {
    await firstValueFrom(service.saveExpectedExpenses$(plan(1)));
    await firstValueFrom(service.saveExpectedExpenses$(plan(2)));
    jasmine.clock().mockDate(new Date(2026, 11, 14, 12));
    await firstValueFrom(service.saveExpectedExpenses$(plan(3)));

    expect(storedHistory()).toEqual([
      {effectiveMonth: '2026-11', payload: plan(2)},
      {effectiveMonth: '2026-12', payload: plan(3)},
    ]);
    expect(await firstValueFrom(service.getExpectedExpenses$())).toEqual(plan(3));
    expect((await firstValueFrom(service.getExpensesHistory$('2026-10'))).plans).toEqual(storedHistory());
  });

  it('uses a plan saved before months were recorded for the current cycle only', async () => {
    localStorage.setItem('expected-expenses', JSON.stringify(plan(5, 25)));
    expect((await firstValueFrom(service.getExpensesHistory$('2026-08'))).plans)
      .toEqual([{effectiveMonth: '2026-10', payload: plan(5, 25)}]);
  });

  it('has no plans when nothing was saved, or only the sample plan was cached', async () => {
    expect((await firstValueFrom(service.getExpensesHistory$('2026-08'))).plans).toEqual([]);
    localStorage.setItem('expected-expenses', JSON.stringify(getDefaultExpectedExpensesModel()));
    expect((await firstValueFrom(service.getExpensesHistory$('2026-08'))).plans).toEqual([]);
  });

  it('reads an account\'s history from the API without touching localStorage', async () => {
    await firstValueFrom(service.saveExpectedExpenses$(plan(1)));
    const before = storedHistory();
    loggedIn = true;
    const account = [{effectiveMonth: '2026-09', payload: plan(9)}];
    api.getExpectedExpensesHistory$.and.returnValue(of(account));

    expect((await firstValueFrom(service.getExpensesHistory$('2026-08'))).plans).toEqual(account);
    expect(api.getExpectedExpensesHistory$).toHaveBeenCalledOnceWith('2026-08');
    expect(storedHistory()).toEqual(before);
  });

  it('never records an account\'s plan locally, and drops local history once account data replaces it', async () => {
    await firstValueFrom(service.saveExpectedExpenses$(plan(1)));
    loggedIn = true;
    api.getExpectedExpenses$.and.returnValue(of(plan(9)));
    await firstValueFrom(service.getExpectedExpenses$());
    expect(storedHistory()).toBeNull();

    await firstValueFrom(service.saveExpectedExpenses$(plan(10)));
    expect(storedHistory()).toBeNull();
    expect(api.saveExpectedExpenses$).toHaveBeenCalledOnceWith(plan(10));
  });
});
