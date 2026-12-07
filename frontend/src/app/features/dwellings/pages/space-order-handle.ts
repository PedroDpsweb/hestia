import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { Component } from '@angular/core';

@Component({
  selector: 'app-space-order-handle',
  host: { 'aria-hidden': 'true' },
  hostDirectives: [CdkDragHandle],
  template: `
    <span class="order-grip">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="9" cy="5" r="1.5" />
        <circle cx="15" cy="5" r="1.5" />
        <circle cx="9" cy="12" r="1.5" />
        <circle cx="15" cy="12" r="1.5" />
        <circle cx="9" cy="19" r="1.5" />
        <circle cx="15" cy="19" r="1.5" />
      </svg>
    </span>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: content-box;
      inline-size: var(--space-order-rail-width, 2rem);
      border-inline-end: 1px solid var(--hestia-mode-edge);
    }
    .order-grip {
      position: relative;
      display: grid;
      place-items: center;
      flex: none;
      inline-size: 44px;
      min-block-size: 44px;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--hestia-mode-ink);
      cursor: grab;
      touch-action: none;
    }
    .order-grip::before {
      position: absolute;
      inset: 3px 9px;
      border-radius: 0.25rem;
      pointer-events: none;
      content: '';
    }
    .order-grip svg {
      position: relative;
    }
    @media (hover: hover) {
      .order-grip:hover::before {
        background: color-mix(in srgb, currentColor 9%, transparent);
      }
    }
    .order-grip:active {
      cursor: grabbing;
    }
    .order-grip:active::before {
      background: color-mix(in srgb, currentColor 14%, transparent);
    }
  `,
})
export class SpaceOrderHandle {}
