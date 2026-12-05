import { Component, inject } from '@angular/core';
import { Store } from '@ngxs/store';
import { TranslocoPipe } from '@jsverse/transloco';
import { DocumentsStore, DownloadDwellingDocument, LoadDwellingDocuments } from './documents.store';

@Component({
  selector: 'app-documents',
  imports: [TranslocoPipe],
  templateUrl: './documents.html',
  styleUrl: './documents.scss',
})
export class Documents {
  private readonly store = inject(Store);

  readonly page = this.store.selectSignal(DocumentsStore.page);

  constructor() {
    this.store.dispatch(new LoadDwellingDocuments());
  }

  downloadDocument(documentId: string): void {
    this.store.dispatch(new DownloadDwellingDocument(documentId));
  }
}
