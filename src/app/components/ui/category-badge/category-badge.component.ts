import {Component, input} from '@angular/core';
import {Category} from '@common/models/category.model';

/** A category name in a pill outlined with the category's color. */
@Component({
  selector: 'ev-category-badge',
  template: '{{ category().name }}',
  styleUrl: './category-badge.component.scss',
  host: {
    '[style.border-color]': 'category().color',
    '[title]': 'category().name',
  },
})
export class CategoryBadgeComponent {
  readonly category = input.required<Category>();
}
