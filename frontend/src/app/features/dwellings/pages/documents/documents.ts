import { CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { Store } from '@ngxs/store';
import { TranslocoPipe } from '@jsverse/transloco';
import { spaceCardOrder } from '@shared/space-cards/space-card-order';
import { SpaceOrderHandle } from '@shared/space-cards/space-order-handle';
import { SpaceIcon } from '@shared/space-cards/space-icon';
import { DocumentsStore, DownloadDwellingDocument, LoadDwellingDocuments } from './documents.store';

@Component({
  selector: 'app-documents',
  imports: [
    CdkDrag,
    CdkDropList,
    MatButtonModule,
    RouterLink,
    SpaceIcon,
    SpaceOrderHandle,
    TranslocoPipe,
  ],
  host: { 'data-flat-space-view': '' },
  templateUrl: './documents.html',
  styleUrl: './documents.scss',
})
export class Documents {
  private readonly store = inject(Store);

  readonly page = this.store.selectSignal(DocumentsStore.page);

  readonly cardOrder = spaceCardOrder(
    () => this.page().documents,
    () => 'documents',
  );

  constructor() {
    this.store.dispatch(new LoadDwellingDocuments());
  }

  downloadDocument(documentId: string): void {
    this.store.dispatch(new DownloadDwellingDocument(documentId));
  }
}
