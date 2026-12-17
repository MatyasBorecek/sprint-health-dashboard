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

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly latest = inject(SnapshotStore).latest;
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  constructor() {
    const injector = inject(Injector);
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
      .subscribe(() =>
        afterNextRender(
          () => {
            const main = this.main().nativeElement;
            const h1 = main.querySelector<HTMLElement>('h1[tabindex]');
            (h1 ?? main).focus();
          },
          { injector },
        ),
      );
  }
}
