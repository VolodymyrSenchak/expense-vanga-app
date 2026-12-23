import {Component, computed, inject, signal} from '@angular/core';
import {DecimalPipe} from '@angular/common';
import {RouterLink} from '@angular/router';
import {BreakpointObserver, Breakpoints} from '@angular/cdk/layout';
import {toObservable, toSignal} from '@angular/core/rxjs-interop';
import {MatButtonModule} from '@angular/material/button';
import {MatButtonToggleModule} from '@angular/material/button-toggle';
import {MatCardModule} from '@angular/material/card';
import {MatIconModule} from '@angular/material/icon';
import {catchError, combineLatest, distinctUntilChanged, map, Observable, of, startWith, switchMap, tap} from 'rxjs';
import {AuthStore, ExpensesHistoryService} from '@common/services';
import {HistoryCycleModel, HistoryModel, HistoryRange} from '@common/models/expenses-history.model';
import {DATE_UTILS} from '@common/utils/date.utils';
import {LoadingComponent} from '@components/loading';
import {EmptyStateComponent, PageHeaderComponent, StatComponent} from '@components/ui';
import {HistoryChartComponent} from './history-chart/history-chart.component';

type HistoryState =
  | {status: 'loading' | 'error'}
  | {status: 'ready'; history: HistoryModel & {currency: string}};

@Component({
  selector: 'app-history-page',
  imports: [
    DecimalPipe,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatIconModule,
    LoadingComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    StatComponent,
    HistoryChartComponent,
  ],
  templateUrl: './history.page.html',
  styleUrl: './history.page.scss',
})
export class HistoryPageComponent {
  private readonly historyService = inject(ExpensesHistoryService);
  private readonly authStore = inject(AuthStore);

  readonly isMobile = toSignal(
    inject(BreakpointObserver).observe([Breakpoints.Handset]).pipe(map(result => result.matches))
  );

  readonly range = signal<HistoryRange>(3);
  private readonly attempt = signal(0);

  /** True while a request for the account's history is running. */
  private loadingAccount = false;

  /**
   * Reloads on a new range, on retry, and when the user logs in or out while the page is open.
   * A failed request logs the user out (HttpAuthInterceptor). That must show as an error, not as
   * whatever local data is left.
   */
  readonly state = toSignal(
    combineLatest([
      toObservable(this.range),
      toObservable(this.attempt),
      this.authStore.session$.pipe(map(session => !!session?.access_token), distinctUntilChanged()),
    ]).pipe(
      switchMap(([range, , loggedIn]): Observable<HistoryState> => {
        const loggedOutByFailure = this.loadingAccount && !loggedIn;
        this.loadingAccount = loggedIn;
        if (loggedOutByFailure) return of<HistoryState>({status: 'error'});

        return this.historyService.getHistory$(range).pipe(
          map((history): HistoryState => ({status: 'ready', history})),
          startWith<HistoryState>({status: 'loading'}),
          catchError(() => of<HistoryState>({status: 'error'})),
          tap(state => this.loadingAccount = loggedIn && state.status === 'loading'),
        );
      }),
    ),
    {initialValue: {status: 'loading'} as HistoryState},
  );

  private readonly cycles = computed<HistoryCycleModel[]>(() => {
    const state = this.state();
    return state.status === 'ready' ? state.history.cycles : [];
  });

  readonly firstDay = computed(() => {
    const first = this.cycles()[0];
    return first ? DATE_UTILS.format(first.days[0].date, 'short-date') : '';
  });

  readonly subtitle = computed(() => this.firstDay()
    ? `${this.firstDay()} to today`
    : 'What you earned and spent, month by month.');

  readonly totals = computed(() => ({
    earned: this.cycles().reduce((sum, c) => sum + c.earned, 0),
    spent: this.cycles().reduce((sum, c) => sum + c.actualSpent, 0),
  }));

  readonly newestFirst = computed(() => this.cycles().map((c, index, all) => ({
    month: c.month,
    label: `${DATE_UTILS.format(c.days[0].date, 'short-month-day')} – ${index === all.length - 1
      ? 'today'
      : DATE_UTILS.format(c.days.at(-1)!.date, 'short-month-day')}`,
    earned: c.earned,
    spent: c.actualSpent,
  })).reverse());

  retry(): void {
    this.attempt.update(n => n + 1);
  }
}
