import { ErrorHandler, Injectable, signal, untracked } from '@angular/core';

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

  /** The message for the last unexpected error, or null once the user has dismissed it. */
  readonly lastMessage = this.message.asReadonly();

  handleError(error: unknown): void {
    console.error(error);
    // May be called from inside a reactive context (an effect or a template that threw).
    untracked(() => this.message.set(UNEXPECTED_ERROR_MESSAGE));
  }

  dismiss(): void {
    this.message.set(null);
  }
}
