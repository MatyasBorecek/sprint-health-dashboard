import { ErrorHandler, inject, Injectable, Injector, PendingTasks, signal } from '@angular/core';

/** Generic on purpose: an error's own text can quote the user's Jira data or internals. */
export const UNEXPECTED_ERROR_MESSAGE =
  'Something went wrong. If the app stops responding, reload the page.';

/**
 * The app's ErrorHandler: every uncaught error (Angular's own, plus window errors and unhandled
 * rejections via `provideBrowserGlobalErrorListeners`) is logged and turned into a message the shell
 * shows in a dismissible alert. Errors a page already handles (e.g. a failed `resource()`) never get
 * here, so this is the safety net, not the way to report expected failures.
 */
@Injectable({ providedIn: 'root' })
export class AppErrorHandler implements ErrorHandler {
  private readonly message = signal<string | null>(null);
  /** PendingTasks itself depends on ErrorHandler, so it is looked up on first use. */
  private readonly injector = inject(Injector);

  /** The message for the last unexpected error, or null once the user has dismissed it. */
  readonly lastMessage = this.message.asReadonly();

  handleError(error: unknown): void {
    console.error(error);
    // Set after the current call stack: an error thrown while rendering aborts that change
    // detection pass, and a signal written during it schedules no new one, so the alert would not
    // render. A microtask also runs outside any reactive context the error came from. The pending
    // task keeps the app unstable until the alert is set (and its render scheduled).
    const done = this.injector.get(PendingTasks).add();
    queueMicrotask(() => {
      this.message.set(UNEXPECTED_ERROR_MESSAGE);
      done();
    });
  }

  dismiss(): void {
    this.message.set(null);
  }
}
