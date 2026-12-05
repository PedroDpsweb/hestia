import {
  afterNextRender,
  Injector,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Actions, Store, ofActionSuccessful } from '@ngxs/store';
import { DeleteRoom, LoadRooms, SaveRoom } from './rooms.actions';
import { RoomsQuery } from './rooms.query';
import { Room } from './rooms.service';

@Component({
  selector: 'app-rooms',
  imports: [MatButtonModule, ReactiveFormsModule, RouterLink, TranslocoPipe],
  templateUrl: './rooms.html',
  styleUrl: './rooms.scss',
})
export class Rooms {
  private readonly store = inject(Store);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  readonly dwellingId = input.required<string>();
  readonly page = this.store.selectSignal(RoomsQuery.page);
  readonly room = signal<Room | null>(null);
  readonly isDeleting = signal(false);
  readonly form = inject(FormBuilder).nonNullable.group({
    name: [
      '',
      (control: AbstractControl<string>) => (control.value.trim() ? null : { required: true }),
    ],
  });

  constructor() {
    effect(() => {
      const dwellingId = this.dwellingId();
      untracked(() => {
        const dialog = this.dialog()?.nativeElement;
        if (dialog?.open) dialog.close();
        this.store.dispatch(new LoadRooms(dwellingId));
      });
    });
    inject(Actions)
      .pipe(ofActionSuccessful(SaveRoom, DeleteRoom), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((action) => {
        if (action.dwellingId !== this.dwellingId() || this.page().error || this.page().isLoading)
          return;
        if (this.dialog()?.nativeElement.open) {
          this.dialog()?.nativeElement.close();
          if (action instanceof DeleteRoom) this.heading()?.nativeElement.focus();
        }
      });
  }

  load(): void {
    this.store.dispatch(new LoadRooms(this.dwellingId()));
  }

  open(room: Room | null, isDeleting = false): void {
    this.room.set(room);
    this.isDeleting.set(isDeleting);
    this.form.reset({ name: room?.name ?? '' });
    const dialog = this.dialog()?.nativeElement;
    dialog?.showModal();
    afterNextRender(
      () => {
        if (dialog?.open)
          dialog.querySelector<HTMLElement>(isDeleting ? '[data-cancel]' : 'input')?.focus();
      },
      { injector: this.injector },
    );
  }

  save(): void {
    if (this.page().isLoading) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.store.dispatch(
      new SaveRoom(
        this.dwellingId(),
        this.room()?.id ?? null,
        this.form.controls.name.value.trim(),
      ),
    );
  }

  delete(): void {
    const room = this.room();
    if (room && !this.page().isLoading)
      this.store.dispatch(new DeleteRoom(this.dwellingId(), room.id));
  }

  preventCancelWhileLoading(event: Event): void {
    if (this.page().isLoading) event.preventDefault();
  }
}
