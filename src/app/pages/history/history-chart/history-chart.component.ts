import {Component, computed, inject, input, LOCALE_ID, signal} from '@angular/core';
import {formatNumber} from '@angular/common';
import {MatButtonToggleModule} from '@angular/material/button-toggle';
import {ChartConfiguration, ChartOptions} from 'chart.js';
import {BaseChartDirective} from 'ng2-charts';
import {ChartThemeService, chartScales, withAlpha} from '@common/charts/chart-theme';
import {HistoryCycleModel} from '@common/models/expenses-history.model';
import {DATE_UTILS} from '@common/utils/date.utils';
import {LegendKeyComponent, LegendKeyItem} from '@components/ui';

/** Balance: expected left vs actual left, day by day. Totals: earned vs spent, per salary cycle. */
@Component({
  selector: 'app-history-chart',
  imports: [BaseChartDirective, MatButtonToggleModule, LegendKeyComponent],
  templateUrl: './history-chart.component.html',
  styleUrl: './history-chart.component.scss',
  host: {'[class.compact]': 'compact()'},
})
export class HistoryChartComponent {
  private readonly chartTheme = inject(ChartThemeService);
  private readonly locale = inject(LOCALE_ID);

  readonly cycles = input.required<HistoryCycleModel[]>();
  /** Phone layout: shorter chart. */
  readonly compact = input(false);

  readonly view = signal<'balance' | 'totals'>('balance');

  private readonly days = computed(() => this.cycles().flatMap(c => c.days));

  readonly legend = computed<LegendKeyItem[]>(() => this.view() === 'balance'
    ? [
      {label: 'Expected left, by your plan', mark: 'line', tone: 'muted'},
      {label: 'Actual left', mark: 'thick', tone: 'accent'},
    ]
    : [
      {label: 'Earned', mark: 'bar', tone: 'muted'},
      {label: 'Spent', mark: 'bar', tone: 'accent'},
    ]);

  readonly chartData = computed<ChartConfiguration<'line' | 'bar'>['data']>(() => {
    const colors = this.chartTheme.colors();

    if (this.view() === 'balance') {
      const days = this.days();
      return {
        labels: days.map(d => DATE_UTILS.format(d.date, 'short-month-day')),
        datasets: [
          {
            type: 'line',
            label: 'Expected left',
            data: days.map(d => d.expectedAmountLeft),
            borderColor: colors.muted,
            backgroundColor: colors.muted,
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 4,
          },
          {
            type: 'line',
            label: 'Actual left',
            data: days.map(d => d.actualAmountLeft),
            borderColor: colors.accent,
            backgroundColor: withAlpha(colors.accent, 0.08),
            fill: 'start',
            borderWidth: 3,
            pointRadius: 0,
            pointHoverRadius: 6,
          },
        ],
      };
    }

    const cycles = this.cycles();
    return {
      labels: cycles.map(c => DATE_UTILS.format(c.days[0].date, 'short-month-day')),
      datasets: [
        {
          type: 'bar',
          label: 'Earned',
          data: cycles.map(c => c.earned),
          backgroundColor: withAlpha(colors.muted, 0.35),
          borderRadius: 4,
          maxBarThickness: 48,
        },
        {
          type: 'bar',
          label: 'Spent',
          data: cycles.map(c => c.actualSpent),
          backgroundColor: colors.accent,
          borderRadius: 4,
          maxBarThickness: 48,
        },
      ],
    };
  });

  readonly chartOptions = computed<ChartOptions<'line' | 'bar'>>(() => {
    const colors = this.chartTheme.colors();
    // The full date (or cycle) for the tooltip: a year of short labels repeats itself.
    const titles = this.view() === 'balance'
      ? this.days().map(d => DATE_UTILS.format(d.date, 'short-date'))
      : this.cycles().map(c =>
        `${DATE_UTILS.format(c.days[0].date, 'short-date')} – ${DATE_UTILS.format(c.days.at(-1)!.date, 'short-date')}`);

    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: {duration: 0},
      interaction: {mode: 'index', intersect: false},
      scales: chartScales(colors),
      plugins: {
        legend: {display: false},
        tooltip: {
          backgroundColor: colors.ink,
          titleColor: colors.surface,
          bodyColor: colors.surface,
          titleFont: {family: colors.fontBody, weight: 600},
          bodyFont: {family: colors.fontMono},
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            title: items => titles[items[0]?.dataIndex] ?? '',
            label: ctx => `${ctx.dataset.label}: ${formatNumber(ctx.parsed.y, this.locale, '1.2-2')}`,
          },
        },
      },
    };
  });
}
