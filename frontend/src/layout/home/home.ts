import { Component, OnInit, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Store } from '@ngxs/store';
import { AuthQuery } from '@kernel/auth/store/auth.query';
import { CheckForDwellings } from './store/home.actions';
import { HomeQuery } from './store/home.query';

@Component({
  selector: 'app-home',
  imports: [MatButtonModule, RouterLink, TranslocoPipe],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home implements OnInit {
  private readonly store = inject(Store);

  readonly user = this.store.selectSignal(AuthQuery.user);
  readonly hasDwellings = this.store.selectSignal(HomeQuery.hasDwellings);
  readonly isLoading = this.store.selectSignal(HomeQuery.isLoading);
  readonly error = this.store.selectSignal(HomeQuery.error);

  ngOnInit(): void {
    this.checkDwellings();
  }

  checkDwellings(): void {
    this.store.dispatch(new CheckForDwellings());
  }
}
