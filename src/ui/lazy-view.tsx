import { lazy, useState } from 'react';
import type { ComponentType } from 'react';

export interface LazyView<P extends object> {
  /** Renders the view: directly once it has loaded, else through React.lazy (inside a Suspense boundary). */
  View: ComponentType<P>;
  /** Loads the view's chunk; safe to call any number of times (U3 prefetching). */
  load: () => Promise<ComponentType<P>>;
  /**
   * Step 12 G3: after the view's boundary caught a failed load, the next visit tries the chunk again. Call it from the
   * boundary's `onError`; it does nothing unless the last attempt failed.
   */
  retry: () => void;
}

/**
 * A view loaded on demand (Step 07 U7) that can be prefetched (Step 10 U3). Once loaded, a new instance renders the
 * component directly, so it never suspends: a view transition then captures the real view, not "Opening…". Each
 * instance keeps the component it started with, so it is never remounted when the chunk arrives.
 *
 * Step 12 G3: a failed chunk is not tried again while the same visit is still rendering (React runs a suspended
 * component's state initializer again on each retry, so a new lazy there would import for ever and never reach the
 * error boundary). The rejected lazy throws to the view's ViewBoundary; its `onError` calls `retry`, and the next
 * visit gets a new lazy component that imports the chunk again.
 */
export function lazyView<P extends object>(importer: () => Promise<ComponentType<P>>): LazyView<P> {
  let loaded: ComponentType<P> | null = null;
  let pending: Promise<ComponentType<P>> | null = null;
  let failed = false;
  const load = (): Promise<ComponentType<P>> => {
    if (loaded !== null) return Promise.resolve(loaded);
    pending ??= importer().then(
      (component) => {
        loaded = component;
        return component;
      },
      (error: unknown) => {
        pending = null;
        throw error;
      },
    );
    return pending;
  };
  const makeLazy = (): ComponentType<P> =>
    lazy(() =>
      load().then(
        (component) => ({ default: component }),
        (error: unknown) => {
          failed = true;
          throw error;
        },
      ),
    ) as unknown as ComponentType<P>;
  let current: ComponentType<P> = makeLazy();
  const retry = () => {
    if (!failed || loaded !== null) return;
    failed = false;
    current = makeLazy();
  };
  function View(props: P) {
    const [Component] = useState<ComponentType<P>>(() => loaded ?? current);
    return <Component {...props} />;
  }
  return { View, load, retry };
}
