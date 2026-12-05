import { Injectable, inject } from '@angular/core';
import { Action, State, StateContext } from '@ngxs/store';
import { DeleteRoom, LoadRooms, SaveRoom } from './rooms.actions';
import { Room, RoomsService } from './rooms.service';
import { INITIAL_ROOMS_STATE, RoomsStateModel } from './rooms.state';

@State<RoomsStateModel>({ name: 'rooms', defaults: INITIAL_ROOMS_STATE })
@Injectable()
export class RoomsStore {
  private readonly service = inject(RoomsService);
  private pendingWrite?: Promise<void>;

  @Action(LoadRooms, { cancelUncompleted: true })
  async load(context: StateContext<RoomsStateModel>, { dwellingId }: LoadRooms) {
    const version = context.getState().version + 1;
    context.setState({ ...INITIAL_ROOMS_STATE, version, dwellingId, isLoading: true });
    try {
      if (this.pendingWrite) await this.pendingWrite;
      const result = await this.service.load(dwellingId);
      if (context.getState().version === version)
        context.patchState({ ...result, isLoading: false });
    } catch (error) {
      if (context.getState().version !== version) return;
      const code = error instanceof Object && 'code' in error ? error.code : undefined;
      const key =
        code === 'PT409'
          ? 'ambiguous'
          : code === 'PT422'
            ? 'invalidHierarchy'
            : code === 'PT404' || code === 'PGRST116' || code === '22P02'
              ? 'unavailable'
              : 'loadError';
      context.patchState({ isLoading: false, error: { key } });
    }
  }

  @Action(SaveRoom)
  save(context: StateContext<RoomsStateModel>, { dwellingId, id, name }: SaveRoom) {
    return this.write(context, dwellingId, async (floorId, rooms) => {
      const room = await this.service.save(floorId, id, name);
      return id === null
        ? [...rooms, room]
        : rooms.map((existing) => (existing.id === id ? room : existing));
    });
  }

  @Action(DeleteRoom)
  delete(context: StateContext<RoomsStateModel>, { dwellingId, id }: DeleteRoom) {
    return this.write(context, dwellingId, async (floorId, rooms) => {
      await this.service.delete(floorId, id);
      return rooms.filter((room) => room.id !== id);
    });
  }

  private write(
    context: StateContext<RoomsStateModel>,
    dwellingId: string,
    update: (floorId: string, rooms: Room[]) => Promise<Room[]>,
  ) {
    const state = context.getState();
    if (state.dwellingId !== dwellingId || !state.floorId || state.isLoading) return;
    context.patchState({ isLoading: true, error: null });
    this.pendingWrite = update(state.floorId, state.rooms)
      .then((rooms) => {
        if (context.getState().version === state.version)
          context.patchState({ rooms, isLoading: false });
      })
      .catch(() => {
        if (context.getState().version === state.version) {
          context.patchState({ isLoading: false, error: { key: 'writeError' } });
        }
      })
      .finally(() => {
        this.pendingWrite = undefined;
      });
    return this.pendingWrite;
  }
}
