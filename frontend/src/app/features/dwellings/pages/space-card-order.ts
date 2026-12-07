import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { DOCUMENT } from '@angular/common';
import { computed, inject, signal } from '@angular/core';
import { AuthQuery } from '@kernel/auth/store/auth.query';
import { Store } from '@ngxs/store';

export function spaceCardOrder<T extends { id: string }>(
  items: () => readonly T[],
  scope: () => string | null,
) {
  const document = inject(DOCUMENT);
  const user = inject(Store).selectSignal(AuthQuery.user);
  const sessionOrder = signal<Record<string, string[]>>({});
  const storageKey = computed(() => {
    const owner = user()?.id;
    const list = scope();
    return owner && list ? `hestia:card-order:v1:${owner}:${list}` : null;
  });

  function read(key: string): string[] {
    try {
      const raw = document.defaultView?.localStorage.getItem(key);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [];
    } catch {
      return [];
    }
  }

  const order = computed(() => {
    const key = storageKey();
    return key ? (sessionOrder()[key] ?? read(key)) : [];
  });
  const ordered = computed(() => {
    const rank = new Map(order().map((id, index) => [id, index]));
    return [...items()].sort(
      (left, right) =>
        (rank.get(left.id) ?? Number.MAX_SAFE_INTEGER) -
        (rank.get(right.id) ?? Number.MAX_SAFE_INTEGER),
    );
  });

  function move(from: number, to: number) {
    const key = storageKey();
    const ids = ordered().map(({ id }) => id);
    if (!key || from === to || from < 0 || from >= ids.length || to < 0 || to >= ids.length) {
      return;
    }
    moveItemInArray(ids, from, to);
    sessionOrder.update((current) => ({ ...current, [key]: ids }));
    try {
      document.defaultView?.localStorage.setItem(key, JSON.stringify(ids));
    } catch {
      // Storage can be blocked; the order stays available while this view is open.
    }
  }

  function drop(event: CdkDragDrop<unknown>) {
    if (event.isPointerOverContainer && event.previousContainer === event.container) {
      move(event.previousIndex, event.currentIndex);
    }
  }

  return { ordered, enabled: computed(() => !!storageKey() && ordered().length > 1), drop };
}
