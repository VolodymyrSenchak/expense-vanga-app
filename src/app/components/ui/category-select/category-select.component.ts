import {Component, computed, input, model} from '@angular/core';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatSelectModule} from '@angular/material/select';
import {Category} from '@common/models/category.model';
import {resolveCategory} from '@common/utils/category.utils';
import {CategoryBadgeComponent} from '../category-badge/category-badge.component';

/** Optional category of an expense. A category removed from the plan stays on offer while it is selected. */
@Component({
  selector: 'ev-category-select',
  imports: [MatFormFieldModule, MatSelectModule, CategoryBadgeComponent],
  templateUrl: './category-select.component.html',
  styleUrl: './category-select.component.scss',
})
export class CategorySelectComponent {
  readonly categories = input.required<Category[]>();
  readonly value = model<Category | null>(null);
  readonly disabled = input(false);
  readonly hint = input('');

  readonly selected = computed(() => resolveCategory(this.value(), this.categories()));
  readonly options = computed(() => {
    const selected = this.selected();
    const categories = this.categories();
    return !selected || categories.includes(selected) ? categories : [...categories, selected];
  });

  select(id: string): void {
    this.value.set(this.options().find(c => c.id === id) ?? null);
  }
}
