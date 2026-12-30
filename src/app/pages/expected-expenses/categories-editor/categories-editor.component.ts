import { afterNextRender, Component, ElementRef, inject, Injector, input, viewChildren } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Category } from '@common/models/category.model';
import { getNextColor } from '@common/utils/category.utils';

export function createCategoryGroup(formBuilder: FormBuilder, category: Category): FormGroup {
  return formBuilder.group({
    id: [category.id],
    // The pattern rejects names made only of spaces.
    name: [category.name, [Validators.required, Validators.pattern(/\S/)]],
    color: [category.color],
  });
}

/** The user's own expense categories: a color and a name for each. */
@Component({
  selector: 'app-categories-editor',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  templateUrl: './categories-editor.component.html',
  styleUrl: './categories-editor.component.scss',
})
export class CategoriesEditorComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly injector = inject(Injector);
  private readonly nameInputs = viewChildren<ElementRef<HTMLInputElement>>('nameInput');

  readonly categories = input.required<FormArray>();

  add(): void {
    const colors = (this.categories().value as Category[]).map(c => c.color);
    this.categories().push(createCategoryGroup(this.formBuilder, {
      id: crypto.randomUUID(),
      name: '',
      color: getNextColor(colors),
    }));
    afterNextRender(() => this.nameInputs().at(-1)?.nativeElement.focus(), {injector: this.injector});
  }

  remove(index: number): void {
    this.categories().removeAt(index);
  }

  getGroup(index: number): FormGroup {
    return this.categories().at(index) as FormGroup;
  }
}
