import { Injectable, inject } from '@angular/core';
import { Action, State, StateContext } from '@ngxs/store';
import { Dwelling } from '@app/features/dwellings/internal/models/dwelling.model';
import { DwellingsService } from '@app/features/dwellings/internal/services/dwellings.service';
import { DeleteDwelling, LoadDwellings, SaveDwelling } from './dwellings.actions';
import { DwellingsStateModel, INITIAL_DWELLINGS_STATE } from './dwellings.state';

@State<DwellingsStateModel>({ name: 'dwellings', defaults: INITIAL_DWELLINGS_STATE })
@Injectable()
export class DwellingsStore {
  private readonly service = inject(DwellingsService);
  private pendingWrite?: Promise<void>;

  @Action(LoadDwellings, { cancelUncompleted: true })
  async load(context: StateContext<DwellingsStateModel>) {
    if (this.pendingWrite) await this.pendingWrite;
    context.setState({ ...INITIAL_DWELLINGS_STATE, isLoading: true });
    try {
      context.patchState({
        dwellings: await this.service.list(),
        hasLoaded: true,
        isLoading: false,
      });
    } catch (error) {
      this.recordError(context, error);
    }
  }

  @Action(SaveDwelling)
  save(context: StateContext<DwellingsStateModel>, { details, id }: SaveDwelling) {
    return this.write(context, async (dwellings) => {
      const dwelling = await this.service.save(details, id);
      return id === null
        ? [...dwellings, dwelling]
        : dwellings.map((item) => (item.id === id ? dwelling : item));
    });
  }

  @Action(DeleteDwelling)
  delete(context: StateContext<DwellingsStateModel>, { id }: DeleteDwelling) {
    return this.write(context, async (dwellings) => {
      await this.service.delete(id);
      return dwellings.filter((dwelling) => dwelling.id !== id);
    });
  }

  private write(
    context: StateContext<DwellingsStateModel>,
    update: (dwellings: Dwelling[]) => Promise<Dwelling[]>,
  ) {
    const { dwellings, hasLoaded, isLoading } = context.getState();
    if (!hasLoaded || isLoading) return;
    context.patchState({ isLoading: true, error: null });
    this.pendingWrite = update(dwellings)
      .then((updated) => context.patchState({ dwellings: updated, isLoading: false }))
      .catch((error: unknown) => this.recordError(context, error))
      .finally(() => {
        this.pendingWrite = undefined;
      });
    return this.pendingWrite;
  }

  private recordError(context: StateContext<DwellingsStateModel>, error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    context.patchState({ error: message, isLoading: false });
  }
}
