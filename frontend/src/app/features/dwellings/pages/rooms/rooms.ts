import {
  afterNextRender,
  Injector,
  Component,
  computed,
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
import { DeleteFloor, DeleteRoom, LoadRooms, SaveFloor, SaveRoom } from './rooms.actions';
import { RoomsQuery } from './rooms.query';
import { Floor, Room } from './rooms.service';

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
  readonly editingFloor = signal(false);
  readonly selectedFloor = computed(() =>
    this.page().floors.find((floor) => floor.id === this.page().floorId),
  );
  readonly confirmedRoomIds = signal<string[]>([]);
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
      .pipe(
        ofActionSuccessful(SaveRoom, DeleteRoom, SaveFloor, DeleteFloor),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((action) => {
        const error = this.page().error?.key;
        if (
          action.dwellingId !== this.dwellingId() ||
          this.page().isLoading ||
          (error && !(action instanceof DeleteFloor && error === 'loadError'))
        )
          return;
        if (this.dialog()?.nativeElement.open) {
          this.dialog()?.nativeElement.close();
          if (action instanceof DeleteRoom || action instanceof DeleteFloor)
            this.heading()?.nativeElement.focus();
        }
      });
  }

  load(floorId?: string): void {
    this.dialog()?.nativeElement.close();
    this.store.dispatch(new LoadRooms(this.dwellingId(), floorId));
  }

  openFloor(floor: Floor | null, isDeleting = false): void {
    this.confirmedRoomIds.set(this.page().rooms.map(({ id }) => id));
    this.open(floor, isDeleting, true);
  }

  open(room: Room | null, isDeleting = false, editingFloor = false): void {
    this.editingFloor.set(editingFloor);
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
    const id = this.room()?.id ?? null;
    const name = this.form.controls.name.value.trim();
    this.store.dispatch(
      this.editingFloor()
        ? new SaveFloor(this.dwellingId(), id, name)
        : new SaveRoom(this.dwellingId(), id, name),
    );
  }

  delete(): void {
    const item = this.room();
    if (!item || this.page().isLoading) return;
    this.store.dispatch(
      this.editingFloor()
        ? new DeleteFloor(this.dwellingId(), item.id, item.name, this.confirmedRoomIds())
        : new DeleteRoom(this.dwellingId(), item.id),
    );
  }

  preventCancelWhileLoading(event: Event): void {
    if (this.page().isLoading) event.preventDefault();
  }
}
