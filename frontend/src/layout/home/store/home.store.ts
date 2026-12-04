import { Injectable, inject } from '@angular/core';
import { Action, State, StateContext } from '@ngxs/store';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import { CheckForDwellings } from './home.actions';
import { HomeStateModel, INITIAL_HOME_STATE } from './home.state';

@State<HomeStateModel>({ name: 'home', defaults: INITIAL_HOME_STATE })
@Injectable()
export class HomeStore {
  private readonly supabase = inject(SupabaseService).client;

  @Action(CheckForDwellings, { cancelUncompleted: true })
  async check(context: StateContext<HomeStateModel>) {
    context.setState({ ...INITIAL_HOME_STATE, isLoading: true });
    try {
      const { data } = await this.supabase
        .from('spaces')
        .select('id')
        .eq('kind', 'dwelling')
        .is('parent_id', null)
        .limit(1)
        .throwOnError();
      context.patchState({ hasDwellings: data.length > 0, isLoading: false });
    } catch (error) {
      context.patchState({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
    }
  }
}
