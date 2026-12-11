import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates } from '@ngxs/store';
import { NaviImportStore } from './navi-import.store';
import { NaviImport } from './navi-import';

export const naviImportRoutes: Routes = [
  {
    path: '',
    component: NaviImport,
    providers: [provideStates([NaviImportStore]), provideTranslocoScope('naviImport')],
  },
];
