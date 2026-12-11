import { inject, Injectable } from '@angular/core';
import { Action, State, StateContext } from '@ngxs/store';
import { LoadNaviDemo } from './navi-demo.actions';
import { NaviDemoService } from './navi-demo.service';
import { initialNaviDemoState, NaviDemoState } from './navi-demo.state';

@State<NaviDemoState>({ name: 'naviDemo', defaults: initialNaviDemoState })
@Injectable()
export class NaviDemoStore {
  private readonly service = inject(NaviDemoService);

  @Action(LoadNaviDemo, { cancelUncompleted: true })
  async load(context: StateContext<NaviDemoState>) {
    context.setState(initialNaviDemoState);
    try {
      context.setState(await this.service.load());
    } catch {
      context.setState({ request: 'failed', expenses: [] });
    }
  }
}
