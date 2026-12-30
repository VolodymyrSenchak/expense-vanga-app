import { Component, inject, OnInit, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { Router } from "@angular/router";
import { CurrentExpensesService, ExpensesService, LoadingService} from "../../common/services";
import { Category, DayOfWeek, ExpectedExpensesModel, getDefaultExpectedExpensesModel } from "../../common/models";
import {ReactiveFormsModule, FormBuilder, Validators, FormGroup, UntypedFormGroup} from '@angular/forms';
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import { MatCardModule } from "@angular/material/card";
import { MatButtonToggleModule } from "@angular/material/button-toggle";
import { LoadingComponent} from '../../components/loading';
import { DailyExpensesCalendarComponent } from './daily-expenses-calendar/daily-expenses-calendar.component';
import { CategoriesEditorComponent, createCategoryGroup } from './categories-editor/categories-editor.component';
import { PlanTotalsComponent } from './plan-totals/plan-totals.component';
import { DailyExpensesListComponent } from './daily-expenses-list/daily-expenses-list.component';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { resolveCategory } from '@common/utils/category.utils';
import { getPlanTotals } from '@common/utils/plan-totals.utils';
import { CardTotalComponent, CurrencyAutocompleteComponent, PageHeaderComponent } from '@components/ui';

@Component({
  selector: 'app-expected-expenses-page',
  imports: [
    MatIconModule,
    MatButtonModule,

    ReactiveFormsModule,
    MatInputModule,
    MatSelectModule,
    MatIconModule,
    MatCardModule,
    LoadingComponent,
    DailyExpensesCalendarComponent,
    DailyExpensesListComponent,
    CategoriesEditorComponent,
    PlanTotalsComponent,
    MatButtonToggleModule,
    MatAutocompleteModule,
    PageHeaderComponent,
    CardTotalComponent,
    CurrencyAutocompleteComponent,
  ],
  templateUrl: './expected-expenses.page.html',
  styleUrl: './expected-expenses.page.scss',
})
export class ExpectedExpensesPageComponent implements OnInit {
  readonly expensesService = inject(ExpensesService);
  readonly formBuilder = inject(FormBuilder);
  readonly router = inject(Router);
  readonly loadingSrv = new LoadingService();

  readonly dailyExpensesView = signal<'calendar' | 'list'>('calendar');

  readonly form = this.formBuilder.group({
    name: [''],
    salaryDayOfMonth: [0, [Validators.required, Validators.min(1), Validators.max(31)]],
    earnings: this.formBuilder.array<UntypedFormGroup>([]),
    dailyExpenses: this.formBuilder.array<UntypedFormGroup>([]),
    weeklyExpenses: this.formBuilder.array<UntypedFormGroup>([]),
    categories: this.formBuilder.array<UntypedFormGroup>([]),
  });

  /** Sum of the seven usual-week amounts, as typed. */
  readonly weeklyTotal = toSignal(
    this.form.controls.weeklyExpenses.valueChanges.pipe(
      map(expenses => (expenses as { amount: number }[]).reduce((sum, e) => sum + (Number(e.amount) || 0), 0))
    ),
    { initialValue: 0 }
  );

  /** Categories as typed so far, ready to pick from before the plan is saved. */
  readonly categories = toSignal(
    this.form.controls.categories.valueChanges.pipe(map(categories => this.getNamedCategories(categories))),
    { initialValue: [] }
  );

  /** Totals of the plan as typed so far. */
  readonly totals = toSignal(
    this.form.valueChanges.pipe(map(() => {
      const plan = this.form.getRawValue() as unknown as ExpectedExpensesModel;
      return getPlanTotals({ ...plan, categories: this.getNamedCategories(plan.categories ?? []) }, new Date());
    })),
    { initialValue: null }
  );

  readonly currency = toSignal(inject(CurrentExpensesService).defaultCurrency$);

  async ngOnInit(): Promise<void> {
    const expectedExpenses = (await this.loadingSrv.waitObservable(this.expensesService.getExpectedExpenses$()))
      ?? getDefaultExpectedExpensesModel();

    this.form.patchValue({
      name: expectedExpenses.name,
      salaryDayOfMonth: expectedExpenses.salaryDayOfMonth
    });

    this.form.controls.earnings.clear();
    this.form.controls.weeklyExpenses.clear();
    this.form.controls.dailyExpenses.clear();
    this.form.controls.categories.clear();

    const earnings = expectedExpenses.earnings || [
      { name: 'Zloti', amount: expectedExpenses.mainEarning, currency: 'PLN' }
    ];

    earnings.forEach(e => this.addEarning(e.name, e.amount, e.currency));
    (expectedExpenses.weeklyExpenses || []).forEach(we => this.addWeeklyExpense(we.dayOfWeek, we.amount));

    const categories = expectedExpenses.categories ?? [];
    categories.forEach(c => this.form.controls.categories.push(createCategoryGroup(this.formBuilder, c)));
    (expectedExpenses.dailyExpenses || []).forEach(de => (
      this.addDailyExpense(de.dayOfMonth, de.amount, de.comment, resolveCategory(de.category, categories))
    ));
  }

  getDayOfWeek(weeklyExpense: FormGroup): string {
    return DayOfWeek[(weeklyExpense.controls as any).dayOfWeek.value!];
  }

  addEarning(name: string = '', amount: number = 0, currency: string = ''): void {
    this.form.controls.earnings.push(this.formBuilder.group({
      name: [name, [Validators.required, Validators.min(1), Validators.max(31)]],
      amount: [amount, [Validators.required, Validators.min(0)]],
      currency: [currency, [Validators.required]]
    }) as any);
  }

  addDailyExpense(day: number = 1, amount: number = 0, comment: string = '', category: Category | null = null): void {
    this.form.controls.dailyExpenses.push(this.formBuilder.group({
      dayOfMonth: [day, [Validators.required, Validators.min(1), Validators.max(31)]],
      amount: [amount, [Validators.required]],
      comment: [comment],
      category: [category]
    }) as any);
  }

  addWeeklyExpense(day: DayOfWeek, amount: number): void {
    this.form.controls.weeklyExpenses.push(this.formBuilder.group({
      dayOfWeek: [day, Validators.required],
      amount: [amount, [Validators.required, Validators.min(0)]]
    }) as any);
  }

  removeEarning(index: number): void {
    this.form.controls.earnings.removeAt(index);
  }

  private getNamedCategories(categories: Category[]): Category[] {
    return categories.map(c => ({ ...c, name: c.name.trim() })).filter(c => c.name);
  }

  async submitForm(): Promise<void> {
    if (this.form.valid) {
      const formValue = this.form.value as ExpectedExpensesModel;
      const categories = this.getNamedCategories(this.form.controls.categories.value);
      const model: ExpectedExpensesModel = {
        ...formValue,
        categories,
        dailyExpenses: formValue.dailyExpenses
          .map(e => ({ ...e, category: resolveCategory(e.category, categories) }))
          .sort((a, b) => a.dayOfMonth - b.dayOfMonth),
      };
      await this.loadingSrv.waitObservable(this.expensesService.saveExpectedExpenses$(model), "Saving...");
      await this.router.navigateByUrl('/');
    }
  }
}
