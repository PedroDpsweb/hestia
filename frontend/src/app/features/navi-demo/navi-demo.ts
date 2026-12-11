import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { Store } from '@ngxs/store';
import { LoadNaviDemo } from './navi-demo.actions';
import { NaviDemoQuery } from './navi-demo.query';

@Component({
  selector: 'app-navi-demo',
  imports: [CurrencyPipe, DatePipe, MatButtonModule, TranslocoPipe],
  templateUrl: './navi-demo.html',
  styleUrl: './navi-demo.scss',
})
export class NaviDemo {
  private readonly store = inject(Store);
  readonly page = this.store.selectSignal(NaviDemoQuery.page);

  constructor() {
    this.reload();
  }

  reload() {
    this.store.dispatch(new LoadNaviDemo());
  }
}
