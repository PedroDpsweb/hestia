import { Component, input } from '@angular/core';

const icons = {
  chevronRight: 'm9 6 6 6-6 6',
  addExpense: 'M5 3h10v16H5zM8 7h4m-4 4h4m-4 4h3m8-3v8m-4-4h8',
  edit: 'm14 7 3 3M5 19l4-.8L20 7.2 16.8 4 5.8 15 5 19Z',
  delete: 'M4 7h16m-14 0 1 13h10l1-13M9 7V4h6v3m-5 4v5m4-5v5',
  door: 'M1 18h12M3 18V2h8v16m-3-7h.1',
  document: 'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',
  download: 'M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4',
  stairs: 'M3 20h6v-5h5v-5h5V5h2M3 20v-1',
} as const;

@Component({
  selector: 'app-space-icon',
  template: `
    <svg
      [attr.viewBox]="icon() === 'door' ? '0 0 14 20' : '0 0 24 24'"
      [attr.width]="icon() === 'door' ? 14 : 20"
      height="20"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path [attr.d]="paths[icon()]" />
    </svg>
  `,
  styles: ':host { display: inline-flex; flex: none; }',
  host: { 'aria-hidden': 'true' },
})
export class SpaceIcon {
  readonly icon = input.required<keyof typeof icons>();
  protected readonly paths = icons;
}
