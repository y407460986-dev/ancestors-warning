import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { familyRecordCopy as copy } from '../content/family-record';
import { alertClass, secondaryButton } from './ui-classes';

/** What a view shows when it cannot load or fails (Step 12 G3): the rest of the page keeps working. */
export function ViewFailed() {
  return (
    <section role="alert" className={`mx-auto mt-8 max-w-3xl text-left ${alertClass}`}>
      <p className="text-ink">{copy.status.viewFailed}</p>
      <button type="button" className={`mt-3 ${secondaryButton}`} onClick={() => window.location.reload()}>
        {copy.status.reload}
      </button>
    </section>
  );
}

interface ViewBoundaryProps {
  children?: ReactNode;
  /** Told when the view failed (App mounts the reader again on its next visit). */
  onError?: () => void;
}

interface ViewBoundaryState {
  failed: boolean;
}

/**
 * Step 12 G3: one around every view. If the view throws while rendering, or its chunk does not arrive (a rejected
 * `React.lazy`), only this view shows `ViewFailed`; the header, the nav, the data panel and the save status stay.
 * App keys each lazy view's boundary by its name, so the next visit starts again.
 */
export class ViewBoundary extends Component<ViewBoundaryProps, ViewBoundaryState> {
  override state: ViewBoundaryState = { failed: false };

  static getDerivedStateFromError(): ViewBoundaryState {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('A view could not be shown:', error, info.componentStack);
    this.props.onError?.();
  }

  override render(): ReactNode {
    return this.state.failed ? <ViewFailed /> : this.props.children;
  }
}
