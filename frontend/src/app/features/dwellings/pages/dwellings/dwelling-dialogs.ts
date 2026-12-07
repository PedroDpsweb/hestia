import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { Actions, Store, ofActionSuccessful } from '@ngxs/store';
import { Dwelling } from '../../internal/models/dwelling.model';
import { DeleteDwelling, SaveDwelling } from '../../internal/store/dwellings.actions';
import { DwellingsQuery } from '../../internal/store/dwellings.query';

@Component({
  selector: 'app-dwelling-dialogs',
  imports: [MatButtonModule, ReactiveFormsModule, TranslocoPipe],
  templateUrl: './dwelling-dialogs.html',
  styleUrl: './dwelling-dialogs.scss',
})
export class DwellingDialogs {
  private readonly store = inject(Store);
  private readonly formDialog = viewChild<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly deleteDialog = viewChild<ElementRef<HTMLDialogElement>>('deleteDialog');
  private readonly notaSimpleInput = viewChild<ElementRef<HTMLInputElement>>('notaSimpleInput');
  readonly saved = output<string>();
  readonly deleted = output<string>();
  readonly hasLoaded = this.store.selectSignal(DwellingsQuery.hasLoaded);
  readonly isLoading = this.store.selectSignal(DwellingsQuery.isLoading);
  readonly error = this.store.selectSignal(DwellingsQuery.error);
  readonly notaSimple = signal<File | null>(null);
  readonly editing = signal<Dwelling | null>(null);
  readonly deleting = signal<Dwelling | null>(null);
  readonly form = inject(FormBuilder).nonNullable.group({
    name: [
      '',
      (control: AbstractControl<string>) => (control.value.trim() ? null : { required: true }),
    ],
    cadastralReference: [''],
  });

  constructor() {
    const actions = inject(Actions);
    const destroyRef = inject(DestroyRef);
    actions
      .pipe(ofActionSuccessful(SaveDwelling), takeUntilDestroyed(destroyRef))
      .subscribe(({ id }) => {
        const dialog = this.formDialog()?.nativeElement;
        if (!this.error() && dialog?.open && (this.editing()?.id ?? null) === id) {
          dialog.close();
          if (id) this.saved.emit(id);
        }
      });
    actions
      .pipe(ofActionSuccessful(DeleteDwelling), takeUntilDestroyed(destroyRef))
      .subscribe(({ id }) => {
        const dialog = this.deleteDialog()?.nativeElement;
        if (!this.error() && dialog?.open && this.deleting()?.id === id) {
          dialog.close();
          this.deleted.emit(id);
        }
      });
  }

  close(): void {
    for (const dialog of [this.formDialog()?.nativeElement, this.deleteDialog()?.nativeElement]) {
      if (dialog?.open) dialog.close();
    }
  }

  selectNotaSimple(event: Event): void {
    this.notaSimple.set((event.target as HTMLInputElement).files?.[0] ?? null);
  }

  errorText(message: string): string | null {
    if (message === 'invalid_pdf') return 'dwellings.errors.invalidPdf';
    if (message === 'file_too_large') return 'dwellings.errors.fileTooLarge';
    return null;
  }

  openForm(dwelling: Dwelling | null): void {
    this.editing.set(dwelling);
    this.notaSimple.set(null);
    const input = this.notaSimpleInput()?.nativeElement;
    if (input) input.value = '';
    this.form.reset({
      name: dwelling?.name ?? '',
      cadastralReference: dwelling?.cadastralReference ?? '',
    });
    this.formDialog()?.nativeElement.showModal();
  }

  save(): void {
    if (this.isLoading() || !this.hasLoaded()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, cadastralReference } = this.form.getRawValue();
    const notaSimple = this.notaSimple();
    this.store.dispatch(
      new SaveDwelling(
        {
          name: name.trim(),
          cadastralReference: cadastralReference.trim() || null,
          ...(notaSimple ? { notaSimple } : {}),
        },
        this.editing()?.id ?? null,
      ),
    );
  }

  openDelete(dwelling: Dwelling): void {
    this.deleting.set(dwelling);
    this.deleteDialog()?.nativeElement.showModal();
  }

  delete(): void {
    const dwelling = this.deleting();
    if (dwelling && this.hasLoaded() && !this.isLoading())
      this.store.dispatch(new DeleteDwelling(dwelling.id));
  }

  preventCancelWhileLoading(event: Event): void {
    if (this.isLoading()) event.preventDefault();
  }
}
