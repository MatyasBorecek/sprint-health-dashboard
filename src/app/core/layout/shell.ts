import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { distinctUntilChanged, filter, map, skip } from 'rxjs';
import { SnapshotStore } from '../../data-access';
import { AppErrorHandler } from '../error/app-error-handler';

/**
 * Scrolling is the router's job (`withInMemoryScrolling`: top on a new page, the old position on
 * back/forward, the anchor for a fragment). Moving focus must not scroll as well, or a heading that
 * renders late would jump away from a restored position.
 */
const NO_SCROLL: FocusOptions = { preventScroll: true };

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly latest = inject(SnapshotStore).latest;
  private readonly errors = inject(AppErrorHandler);
  protected readonly errorMessage = this.errors.lastMessage;
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  /** Watches <main> for a page heading that renders only after the page's data has loaded. */
  private lateHeading: MutationObserver | null = null;

  constructor() {
    const injector = inject(Injector);
    inject(DestroyRef).onDestroy(() => this.stopWaitingForHeading());
    // A11y: after an in-app navigation, move focus to the new page (h1 if rendered, else <main>)
    // so screen readers announce it. The first navigation keeps the browser's default focus, and a
    // query-param-only change (e.g. a filter written to the URL while typing) is not a new page.
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        map((e) => e.urlAfterRedirects.split(/[?#]/)[0]),
        distinctUntilChanged(),
        skip(1),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(() => {
        this.stopWaitingForHeading();
        afterNextRender(() => this.focusPage(), { injector });
      });
  }

  /** Hides the error alert and puts focus back on the page, since the focused button disappears. */
  protected dismissError(): void {
    this.errors.dismiss();
    (this.heading() ?? this.main().nativeElement).focus(NO_SCROLL);
  }

  private heading(): HTMLElement | null {
    return this.main().nativeElement.querySelector<HTMLElement>('h1[tabindex]');
  }

  private focusPage(): void {
    const main = this.main().nativeElement;
    const h1 = this.heading();
    if (h1) {
      h1.focus(NO_SCROLL);
      return;
    }
    main.focus(NO_SCROLL);
    // Pages that load data async (sprint, ticket, trends) render their h1 later: move focus on to it
    // then, unless the user has already moved focus somewhere else.
    this.lateHeading = new MutationObserver(() => {
      const late = this.heading();
      if (!late) return;
      this.stopWaitingForHeading();
      if (main.ownerDocument.activeElement === main) late.focus(NO_SCROLL);
    });
    this.lateHeading.observe(main, { childList: true, subtree: true });
  }

  private stopWaitingForHeading(): void {
    this.lateHeading?.disconnect();
    this.lateHeading = null;
  }
}
