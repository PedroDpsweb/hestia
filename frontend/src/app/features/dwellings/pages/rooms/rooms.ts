import { DragDropModule } from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Actions, Store, ofActionSuccessful } from '@ngxs/store';
import { firstValueFrom } from 'rxjs';
import { DeleteFloor, DeleteRoom, LoadRooms, SaveFloor, SaveRoom } from './rooms.actions';
import { RoomsQuery } from './rooms.query';
import { Floor, Room } from './rooms.service';

import { Dwelling } from '../../internal/models/dwelling.model';
import { LoadDwellings } from '../../internal/store/dwellings.actions';
import { DwellingsQuery } from '../../internal/store/dwellings.query';
import { DwellingDialogs } from '../dwellings/dwelling-dialogs';
import { SpaceIcon } from '@shared/space-cards/space-icon';
import { spaceCardOrder } from '@shared/space-cards/space-card-order';
import { SpaceOrderHandle } from '@shared/space-cards/space-order-handle';

@Component({
  selector: 'app-rooms',
  imports: [
    DragDropModule,
    SpaceOrderHandle,
    MatButtonModule,
    ReactiveFormsModule,
    RouterLink,
    SpaceIcon,
    TranslocoPipe,
    NgTemplateOutlet,
    DwellingDialogs,
  ],
  host: { 'data-flat-space-view': '' },
  templateUrl: './rooms.html',
  styleUrl: './rooms.scss',
})
export class Rooms {
  private readonly store = inject(Store);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly dwellingDialogs = viewChild(DwellingDialogs);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly manageFloors = this.route.snapshot.data['manageFloors'] === true;
  readonly roomDetail = this.route.snapshot.data['roomDetail'] === true;
  readonly dwellingId = input.required<string>();
  readonly floor = input<string>();
  readonly detailFloorId = input<string>();
  readonly roomId = input<string>();
  readonly page = this.store.selectSignal(RoomsQuery.page);
  readonly cardOrder = spaceCardOrder(
    () => this.page().rooms,
    () => {
      const page = this.page();
      return page.dwellingId === this.dwellingId() && page.floorId ? `rooms:${page.floorId}` : null;
    },
  );
  readonly dwellingActionsReady = this.store.selectSignal(DwellingsQuery.hasLoaded);
  readonly dwellingActionsLoading = this.store.selectSignal(DwellingsQuery.isLoading);
  readonly dwellingActionsError = this.store.selectSignal(DwellingsQuery.error);
  readonly room = signal<Room | null>(null);
  readonly editingFloor = signal(false);
  readonly selectedFloor = computed(() =>
    this.page().floors.find((floor) => floor.id === this.page().floorId),
  );
  readonly detailRoom = computed(() => {
    const page = this.page();
    return page.dwellingId === this.dwellingId() && page.floorId === this.detailFloorId()
      ? page.rooms.find(({ id }) => id === this.roomId())
      : undefined;
  });
  readonly returnFloor = computed(() => {
    const floorId = this.floor();
    return this.page().floors.some(({ id }) => id === floorId) ? floorId : null;
  });
  readonly confirmedRoomIds = signal<string[]>([]);
  readonly isDeleting = signal(false);
  readonly form = inject(FormBuilder).nonNullable.group({
    name: [
      '',
      (control: AbstractControl<string>) => (control.value.trim() ? null : { required: true }),
    ],
  });

  constructor() {
    if (!this.roomDetail && !this.manageFloors) {
      this.loadDwellingActions();
      effect(() => {
        this.dwellingId();
        untracked(() => this.dwellingDialogs()?.close());
      });
    }
    effect(() => {
      const dwellingId = this.dwellingId();
      const floorId = this.roomDetail ? this.detailFloorId() : this.floor();
      const roomId = this.roomId();
      untracked(() => {
        const dialog = this.dialog()?.nativeElement;
        if (dialog?.open) dialog.close();
        if (!this.roomDetail || roomId) this.store.dispatch(new LoadRooms(dwellingId, floorId));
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
          if (action instanceof DeleteRoom && this.roomDetail && action.id === this.roomId()) {
            void this.router.navigate(['/dwellings', this.dwellingId()], {
              queryParams: { floor: this.detailFloorId() },
              replaceUrl: true,
            });
          } else if (action instanceof DeleteFloor) {
            this.heading()?.nativeElement.focus();
          }
        }
      });
  }

  loadDwellingActions(): void {
    this.store.dispatch(new LoadDwellings());
  }

  openDwelling(isDeleting: boolean): void {
    const page = this.page();
    const dialogs = this.dwellingDialogs();
    if (
      !dialogs ||
      page.dwellingId !== this.dwellingId() ||
      !page.dwellingName ||
      !this.dwellingActionsReady() ||
      this.dwellingActionsLoading()
    )
      return;

    const dwelling: Dwelling = {
      id: this.dwellingId(),
      name: page.dwellingName,
      cadastralReference: page.cadastralReference,
    };
    if (isDeleting) dialogs.openDelete(dwelling);
    else dialogs.openForm(dwelling);
  }

  refreshDwelling(id: string): void {
    if (this.dwellingId() === id) this.load();
  }

  returnToDwellings(id: string): void {
    if (this.dwellingId() === id) void this.router.navigate(['/dwellings'], { replaceUrl: true });
  }

  chooseFloor(floorId: string): void {
    if (this.page().isLoading || this.page().floorId === floorId) return;
    if (this.floor() === floorId) {
      this.load(floorId);
      return;
    }
    void this.router.navigate([], { relativeTo: this.route, queryParams: { floor: floorId } });
  }

  load(floorId = this.roomDetail ? this.detailFloorId() : this.floor()): void {
    const dialog = this.dialog()?.nativeElement;
    if (dialog?.open) dialog.close();
    this.store.dispatch(new LoadRooms(this.dwellingId(), floorId));
  }

  async openFloor(floor: Floor | null, isDeleting = false): Promise<void> {
    if (this.page().isLoading) return;
    if (!isDeleting) {
      this.open(floor, false, true);
      return;
    }
    if (!floor || this.page().floors.length < 2) return;

    const dwellingId = this.dwellingId();
    await firstValueFrom(this.store.dispatch(new LoadRooms(dwellingId, floor.id)), {
      defaultValue: undefined,
    });
    if (this.destroyRef.destroyed || dwellingId !== this.dwellingId()) return;

    const page = this.page();
    const target = page.floors.find(({ id }) => id === floor.id);
    if (
      !target ||
      page.error ||
      page.isLoading ||
      page.floorId !== target.id ||
      page.floors.length < 2
    )
      return;

    this.confirmedRoomIds.set(page.rooms.map(({ id }) => id));
    this.open(target, true, true);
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
