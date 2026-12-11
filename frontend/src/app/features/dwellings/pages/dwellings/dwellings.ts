import { CurrencyPipe } from '@angular/common';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { Component, OnInit, afterNextRender, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Store } from '@ngxs/store';
import { LoadDwellings } from '@app/features/dwellings/internal/store/dwellings.actions';
import { DwellingsQuery } from '@app/features/dwellings/internal/store/dwellings.query';

import { DwellingDialogs } from './dwelling-dialogs';
import { SpaceIcon } from '@shared/space-cards/space-icon';
import { spaceCardOrder } from '@shared/space-cards/space-card-order';
import { SpaceOrderHandle } from '@shared/space-cards/space-order-handle';

@Component({
  selector: 'app-dwellings',
  imports: [
    CurrencyPipe,
    DragDropModule,
    SpaceOrderHandle,
    DwellingDialogs,
    MatButtonModule,
    RouterLink,
    SpaceIcon,
    TranslocoPipe,
  ],
  host: { 'data-flat-space-view': '' },
  templateUrl: './dwellings.html',
  styleUrl: './dwellings.scss',
})
export class Dwellings implements OnInit {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialogs = viewChild.required<DwellingDialogs>('dialogs');

  readonly isEconomy = this.route.snapshot.data['economy'] === true;
  readonly dwellingBasePath = this.isEconomy ? '/economy/dwellings' : '/dwellings';
  readonly homePath = this.isEconomy ? '/economy' : '/';

  readonly historicalTotals: ReadonlyMap<string, number> | null =
    this.route.snapshot.data['dwellingHistoricalTotals'] ?? null;

  readonly dwellings = this.store.selectSignal(DwellingsQuery.dwellings);
  readonly cardOrder = spaceCardOrder(this.dwellings, () => 'dwellings');
  readonly hasLoaded = this.store.selectSignal(DwellingsQuery.hasLoaded);
  readonly isLoading = this.store.selectSignal(DwellingsQuery.isLoading);
  readonly error = this.store.selectSignal(DwellingsQuery.error);

  constructor() {
    afterNextRender(() => {
      if (this.route.snapshot.queryParamMap.get('add') === 'true') {
        this.dialogs().openForm(null);
        void this.router.navigate([], { relativeTo: this.route, replaceUrl: true });
      }
    });
  }

  ngOnInit() {
    this.load();
  }

  load() {
    this.store.dispatch(new LoadDwellings());
  }
}
