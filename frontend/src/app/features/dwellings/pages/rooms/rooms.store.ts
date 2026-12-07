import { Injectable, inject } from '@angular/core';
import { Action, State, StateContext } from '@ngxs/store';
import { DeleteFloor, DeleteRoom, LoadRooms, SaveFloor, SaveRoom } from './rooms.actions';
import { RoomsService } from './rooms.service';
import { INITIAL_ROOMS_STATE, RoomsStateModel } from './rooms.state';

@State<RoomsStateModel>({ name: 'rooms', defaults: INITIAL_ROOMS_STATE })
@Injectable()
export class RoomsStore {
  private readonly service = inject(RoomsService);
  private pendingWrite?: Promise<void>;

  @Action(LoadRooms, { cancelUncompleted: true })
  async load(context: StateContext<RoomsStateModel>, { dwellingId, floorId }: LoadRooms) {
    const previous = context.getState();
    const version = previous.version + 1;
    const retainedFloors =
      previous.dwellingId === dwellingId
        ? {
            floors: previous.floors,
            dwellingName: previous.dwellingName,
            cadastralReference: previous.cadastralReference,
          }
        : {};
    context.setState({
      ...INITIAL_ROOMS_STATE,
      ...retainedFloors,
      version,
      dwellingId,
      isLoading: true,
    });
    try {
      if (this.pendingWrite) await this.pendingWrite;
      const result = await this.service.load(dwellingId, floorId);
      if (context.getState().version === version)
        context.patchState({ ...result, isLoading: false });
    } catch (error) {
      if (context.getState().version !== version) return;
      const code = error instanceof Object && 'code' in error ? error.code : undefined;
      const key =
        code === 'PT422'
          ? 'invalidHierarchy'
          : code === 'PT404' || code === 'PGRST116' || code === '22P02'
            ? 'unavailable'
            : 'loadError';
      context.patchState({ isLoading: false, error: { key } });
    }
  }

  @Action(SaveRoom)
  save(context: StateContext<RoomsStateModel>, { dwellingId, id, name }: SaveRoom) {
    return this.write(context, dwellingId, async ({ floorId, rooms }) => {
      if (!floorId) return {};
      const room = await this.service.save(floorId, id, name);
      return {
        rooms:
          id === null
            ? [...rooms, room]
            : rooms.map((existing) => (existing.id === id ? room : existing)),
      };
    });
  }

  @Action(DeleteRoom)
  delete(context: StateContext<RoomsStateModel>, { dwellingId, id }: DeleteRoom) {
    return this.write(context, dwellingId, async ({ floorId, rooms }) => {
      if (!floorId) return {};
      await this.service.delete(floorId, id);
      return { rooms: rooms.filter((room) => room.id !== id) };
    });
  }

  @Action(SaveFloor)
  saveFloor(context: StateContext<RoomsStateModel>, { dwellingId, id, name }: SaveFloor) {
    return this.write(context, dwellingId, async ({ floors }) => {
      const floor = await this.service.saveFloor(dwellingId, id, name);
      return id === null
        ? { floors: [...floors, floor], floorId: floor.id, rooms: [] }
        : { floors: floors.map((item) => (item.id === id ? floor : item)) };
    });
  }

  @Action(DeleteFloor)
  deleteFloor(context: StateContext<RoomsStateModel>, action: DeleteFloor) {
    return this.write(
      context,
      action.dwellingId,
      async ({ floors }) => {
        await this.service.deleteFloor(action.dwellingId, action.id, action.name, action.roomIds);
        try {
          return await this.service.load(action.dwellingId);
        } catch {
          return {
            floors: floors.filter(({ id }) => id !== action.id),
            floorId: null,
            rooms: [],
            error: { key: 'loadError' },
          };
        }
      },
      true,
    );
  }

  private write(
    context: StateContext<RoomsStateModel>,
    dwellingId: string,
    update: (state: RoomsStateModel) => Promise<Partial<RoomsStateModel>>,
    deletingFloor = false,
  ) {
    const state = context.getState();
    if (state.dwellingId !== dwellingId || state.isLoading || !state.dwellingName) return;
    context.patchState({ isLoading: true, error: null });
    this.pendingWrite = update(state)
      .then((result) => {
        if (context.getState().version === state.version)
          context.patchState({ ...result, isLoading: false });
      })
      .catch((error: unknown) => {
        if (context.getState().version !== state.version) return;
        const code = error instanceof Object && 'code' in error ? error.code : undefined;
        const key =
          deletingFloor && (code === 'PT409' || code === 'PT404')
            ? 'floorChanged'
            : deletingFloor && code === 'PT422'
              ? 'floorLinked'
              : 'writeError';
        context.patchState({ isLoading: false, error: { key } });
      })
      .finally(() => {
        this.pendingWrite = undefined;
      });
    return this.pendingWrite;
  }
}
