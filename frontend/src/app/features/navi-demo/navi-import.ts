import { CurrencyPipe, DatePipe, KeyValuePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { Store } from '@ngxs/store';
import { NaviImportOperation, naviImportPage } from './navi-import.store';

@Component({
  selector: 'app-navi-import',
  imports: [CurrencyPipe, DatePipe, KeyValuePipe, MatButtonModule, RouterLink, TranslocoPipe],
  templateUrl: './navi-import.html',
  styleUrl: './navi-demo.scss',
})
export class NaviImport {
  private readonly store = inject(Store);
  readonly page = this.store.selectSignal(naviImportPage);

  constructor() {
    this.run('dashboard');
  }

  run(action: string, id?: string) {
    this.store.dispatch(new NaviImportOperation({ action, id }));
  }

  approve(id: string) {
    const target = this.page().dashboard;
    if (!target) return;
    this.store.dispatch(
      new NaviImportOperation({
        action: 'approve',
        id,
        dwelling_id: target.dwelling_id,
        group_id: target.group_id,
      }),
    );
  }

  setEnabled(enabled: boolean) {
    this.store.dispatch(new NaviImportOperation({ action: 'switch', enabled }));
  }
}
