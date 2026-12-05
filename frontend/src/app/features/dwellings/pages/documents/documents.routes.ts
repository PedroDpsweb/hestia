import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates } from '@ngxs/store';
import { DwellingsService } from '../../internal/services/dwellings.service';
import { Documents } from './documents';
import { DocumentsStore } from './documents.store';

export const documentsRoutes: Routes = [
  {
    path: '',
    component: Documents,
    providers: [
      provideStates([DocumentsStore]),
      DwellingsService,
      provideTranslocoScope('dwellings'),
    ],
  },
];
