import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { PlanTotalsModel } from '@common/models/plan-totals.model';
import { DATE_UTILS } from '@common/utils/date.utils';
import { AmountComponent, CategoryBadgeComponent, StatComponent } from '@components/ui';

/** What the plan being edited adds up to in the current salary cycle. */
@Component({
  selector: 'app-plan-totals',
  imports: [
    MatCardModule,
    AmountComponent,
    CategoryBadgeComponent,
    StatComponent,
  ],
  templateUrl: './plan-totals.component.html',
  styleUrl: './plan-totals.component.scss',
})
export class PlanTotalsComponent {
  /** Null while the salary day is not valid. */
  readonly totals = input.required<PlanTotalsModel | null>();
  readonly currency = input<string>();

  readonly period = computed(() => {
    const totals = this.totals();
    return totals
      ? `${DATE_UTILS.format(totals.start, 'short-month-day')} – ${DATE_UTILS.format(totals.end, 'short-month-day')}`
      : '';
  });
}
