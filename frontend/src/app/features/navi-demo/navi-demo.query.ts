import { createSelector } from '@ngxs/store';
import { NaviDemoState } from './navi-demo.state';
import { NaviDemoStore } from './navi-demo.store';

export class NaviDemoQuery {
  static readonly page = createSelector([NaviDemoStore], (state: NaviDemoState) => state);
}
