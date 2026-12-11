import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates } from '@ngxs/store';
import { NaviDemo } from './navi-demo';
import { NaviDemoService } from './navi-demo.service';
import { NaviDemoStore } from './navi-demo.store';

export const naviDemoRoutes: Routes = [
  {
    path: '',
    component: NaviDemo,
    providers: [provideStates([NaviDemoStore]), NaviDemoService, provideTranslocoScope('naviDemo')],
  },
];
