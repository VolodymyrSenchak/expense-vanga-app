import {inject, Injectable} from "@angular/core";
import {
  CurrentMoneyAmountModel,
  ExpectedExpensesModel,
  getDefaultExpectedExpensesModel,
  isDefaultExpectedExpensesModel,
  MonthlyExpectedExpensesModel
} from "@common/models";
import {firstValueFrom, forkJoin, map, Observable, of, switchMap, tap} from "rxjs";
import {ExpensesHistoryModel} from '@common/models/expenses-history.model';
import {getEffectiveMonth} from '@common/utils/history.utils';
import {ActualExpenseModel, ActualExpensesModel, getDefaultActualExpensesModel} from '../../models/actual-expenses.model';
import {AuthStore} from '@common/services/auth.local-store';
import {MatSnackBar} from '@angular/material/snack-bar';
import {ExpensesApiProvider} from './expenses-api-provider.service';
import {ExpensesLocalProvider} from './expenses-local-provider.service';

@Injectable({ providedIn: 'root' })
export class ExpensesService {
  private readonly authStore = inject(AuthStore);
  private readonly localProvider = inject(ExpensesLocalProvider);
  private readonly apiProvider = inject(ExpensesApiProvider);
  private readonly snackBar = inject(MatSnackBar);

  private isExpectedLoaded = false;
  private isActualLoaded = false;
  private isCurrentMoneyAmountLoaded = false;

  private isApiMode(): boolean {
    return !!this.authStore.getSession()?.access_token;
  }

  getExpectedExpenses$(): Observable<ExpectedExpensesModel> {
    if (this.isApiMode() && !this.isExpectedLoaded) {
      return this.apiProvider.getExpectedExpenses$().pipe(
        map(expenses => expenses ?? getDefaultExpectedExpensesModel()),
        tap(() => this.isExpectedLoaded = true),
        tap((expenses) => this.localProvider.saveExpectedExpenses$(expenses)),
        // The account's data has just replaced the local plan, so the local plan history no longer belongs to it.
        tap(() => this.localProvider.clearExpectedExpensesHistory()),
      );
    } else {
      return this.localProvider.getExpectedExpenses$().pipe(
        map(expenses => expenses ?? getDefaultExpectedExpensesModel()),
      );
    }
  }

  getActualExpenses$(): Observable<ActualExpensesModel> {
    if (this.isApiMode() && !this.isActualLoaded) {
      return this.apiProvider.getActualExpenses$().pipe(
        map(expenses => expenses ?? getDefaultActualExpensesModel()),
        tap(() => this.isActualLoaded = true),
        tap((expenses) => this.localProvider.saveActualExpenses$(expenses)),
        tap(() => this.localProvider.clearExpectedExpensesHistory()),
      );
    } else {
      return this.localProvider.getActualExpenses$().pipe(
        map(expenses => expenses ?? getDefaultActualExpensesModel()),
      );
    }
  }

  /**
   * Monthly plans needed to show the months from `fromMonth` (YYYY-MM) on, and all actual expenses.
   * With an account everything comes from the API and nothing is cached, so it can't mix with local data.
   */
  getExpensesHistory$(fromMonth: string): Observable<ExpensesHistoryModel> {
    const provider = this.isApiMode() ? this.apiProvider : this.localProvider;
    return forkJoin({
      plans: provider.getExpectedExpensesHistory$(fromMonth).pipe(
        switchMap(plans => plans.length
          ? of(plans)
          : provider.getExpectedExpenses$().pipe(map(plan => this.getPlanWithoutHistory(plan)))),
      ),
      actual: provider.getActualExpenses$().pipe(map(expenses => expenses ?? getDefaultActualExpensesModel())),
    });
  }

  /**
   * A plan last saved before months were recorded has no month of its own.
   * Only the current cycle surely uses it, because that is what Forecast shows.
   */
  private getPlanWithoutHistory(plan: ExpectedExpensesModel | null): MonthlyExpectedExpensesModel[] {
    return !plan || isDefaultExpectedExpensesModel(plan)
      ? []
      : [{effectiveMonth: getEffectiveMonth(plan.salaryDayOfMonth, new Date()), payload: plan}];
  }

  getCurrentMoneyAmount$(): Observable<CurrentMoneyAmountModel> {
    if (this.isApiMode() && !this.isCurrentMoneyAmountLoaded) {
      return this.apiProvider.getCurrentMoneyAmount$().pipe(
        map(money => money ?? { money: [] }),
        tap(() => this.isCurrentMoneyAmountLoaded = true),
        tap((money) => this.localProvider.saveCurrentMoneyAmount$(money)),
      );
    } else {
      return this.localProvider.getCurrentMoneyAmount$().pipe(
        map(expenses => expenses ?? { money: [] }),
      );
    }
  }

  saveCurrentMoneyAmount$(money: CurrentMoneyAmountModel): Observable<boolean> {
    return this.localProvider.saveCurrentMoneyAmount$(money).pipe(
      tap(async () => {
        if (this.isApiMode()) {
          this.showNotification('Saving current money amount...');
          await firstValueFrom(this.apiProvider.saveCurrentMoneyAmount$(money));
        }
      })
    );
  }

  saveExpectedExpenses$(expenses: ExpectedExpensesModel): Observable<boolean> {
    return this.localProvider.saveExpectedExpenses$(expenses).pipe(
      tap(async () => {
        if (this.isApiMode()) {
            this.showNotification('Saving expected expenses...');
            await firstValueFrom(this.apiProvider.saveExpectedExpenses$(expenses));
        } else {
            await firstValueFrom(this.localProvider.saveExpectedExpensesToHistory$(expenses));
        }
      })
    );
  }

  addActualExpense$(value: ActualExpenseModel): Observable<boolean> {
    return this.localProvider.addActualExpense$(value).pipe(
      tap(async () => {
        if (this.isApiMode()) {
          this.showNotification('Changing actual expense...');
          await firstValueFrom(this.apiProvider.addActualExpense$(value));
        }
      })
    );
  }

  deleteActualExpense$(forDate: string): Observable<boolean> {
    return this.localProvider.deleteActualExpense$(forDate).pipe(
      tap(async () => {
        if (this.isApiMode()) {
          this.showNotification('Changing actual expense...');
          await firstValueFrom(this.apiProvider.deleteActualExpense$(forDate));
        }
      })
    );
  }

  private showNotification(message: string): void {
    this.snackBar.open(message, '', {
      horizontalPosition: 'right',
      duration: 1000,
    });
  }
}
