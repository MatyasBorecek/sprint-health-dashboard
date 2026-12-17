import { computed, linkedSignal, Resource, Signal } from '@angular/core';

/** What a page renders for a resource: one of three states, never a half-loaded mix. */
export type SettledView<T> =
  | { readonly status: 'loading'; readonly value: undefined }
  | { readonly status: 'error'; readonly value: undefined }
  | { readonly status: 'ready'; readonly value: T };

interface Keyed<T> {
  readonly key: unknown;
  readonly view: SettledView<T>;
}

/**
 * The state a page shows for `res`. While `res` loads again for the same `key` (a reload after a
 * store write), the last settled state stays on screen, so content, form state and the focused
 * `<h1>` stay in place. A new key (another snapshot) shows loading.
 *
 * Needed because `resource()` drops its value whenever its params change, not only on a new key.
 * "Last settled" is the last state read; a page reads it on every render, so that is what it showed.
 */
export function settledView<T>(res: Resource<T>, key: () => unknown): Signal<SettledView<T>> {
  const keyed = linkedSignal<Keyed<T>, Keyed<T>>({
    source: () => ({ key: key(), view: viewOf(res) }),
    computation: (next, previous) =>
      next.view.status === 'loading' &&
      previous !== undefined &&
      previous.value.view.status !== 'loading' &&
      Object.is(previous.value.key, next.key)
        ? previous.value
        : next,
  });
  return computed(() => keyed().view);
}

function viewOf<T>(res: Resource<T>): SettledView<T> {
  if (res.isLoading()) return { status: 'loading', value: undefined };
  if (res.error() !== undefined) return { status: 'error', value: undefined };
  return { status: 'ready', value: res.value() };
}
