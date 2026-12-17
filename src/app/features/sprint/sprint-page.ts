import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  resource,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { debounceTime, map } from 'rxjs';
import { settledView } from '../../core/resource/settled-view';
import { SnapshotStore } from '../../data-access/snapshot.store';
import {
  EMPTY_ISSUE_FILTER,
  filterIssueRows,
  HEALTH_CHECKS,
  ISSUE_TYPES,
  IssueFilter,
  issueFilterFromParams,
  issueFilterToParams,
  IssueRow,
  IssueType,
  rootCauseBreakdown,
  sameIssueFilter,
  Severity,
  SEVERITIES,
  sprintIssueRows,
} from '../../domain';
import { BarChart, SeverityBadge } from '../../shared/ui';

const CHECK_IDS = HEALTH_CHECKS.map((check) => check.id);
const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'Critical',
  warning: 'Warning',
  ok: 'OK (no findings)',
};

@Component({
  selector: 'app-sprint-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ReactiveFormsModule, RouterLink, SeverityBadge, BarChart],
  templateUrl: './sprint-page.html',
  styleUrl: './sprint-page.scss',
})
export class SprintPage {
  readonly snapshotId = input.required<string>();
  /** Filter query params (bound by the router; absent = undefined, repeated = string[]). */
  readonly q = input<unknown>();
  readonly type = input<unknown>();
  readonly severity = input<unknown>();
  readonly check = input<unknown>();

  private readonly store = inject(SnapshotStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly searchInput = viewChild.required<ElementRef<HTMLInputElement>>('search');
  /** The filter this page last wrote to the URL, so its own echo does not overwrite fresh typing. */
  private lastNavigated: IssueFilter | null = null;

  protected readonly typeOptions = ISSUE_TYPES;
  protected readonly severityOptions = SEVERITIES.map((value) => ({
    value,
    label: SEVERITY_LABELS[value],
  }));
  protected readonly checkOptions = HEALTH_CHECKS.map(({ id, title }) => ({ id, title }));

  /**
   * Keyed on the store version too, defensively: no write happens while this page is mounted today
   * (writes are on the import screen), but a later one must not leave a stale report on screen.
   */
  private readonly data = resource({
    params: () => ({ id: this.snapshotId(), version: this.store.version() }),
    loader: ({ params }) => this.store.loadReport(params.id),
  });
  /** What the template shows; a reload for the same snapshot keeps the report, filters and focus. */
  protected readonly view = settledView(this.data, this.snapshotId);

  protected readonly filters = this.fb.group({
    text: '',
    type: this.fb.control<IssueType | ''>(''),
    severity: this.fb.control<Severity | ''>(''),
    check: '',
  });

  /** The URL is the source of truth for the table: shareable, and the back button restores it. */
  protected readonly urlFilter = computed(() =>
    issueFilterFromParams(
      { q: this.q(), type: this.type(), severity: this.severity(), check: this.check() },
      CHECK_IDS,
    ),
  );

  protected readonly filterParams = computed(() => issueFilterToParams(this.urlFilter()));

  /**
   * What the user settled on in the form; null until they first edit it. URL → form writes use
   * `emitEvent: false`, so only user edits (and the page's own buttons) pass through here.
   */
  private readonly formFilter = toSignal<IssueFilter | null>(
    this.filters.valueChanges.pipe(
      map(() => this.filters.getRawValue()),
      debounceTime(200),
    ),
    { initialValue: null },
  );

  protected readonly title = computed(() => {
    const value = this.view().value;
    return value ? (value.report.sprintName ?? value.snapshot.fileName) : '';
  });

  private readonly allRows = computed<readonly IssueRow[]>(() => {
    const value = this.view().value;
    return value ? sprintIssueRows(value.snapshot, value.report) : [];
  });

  protected readonly totalCount = computed(() => this.allRows().length);
  protected readonly rows = computed(() => filterIssueRows(this.allRows(), this.urlFilter()));
  protected readonly isFiltered = computed(
    () => !sameIssueFilter(this.urlFilter(), EMPTY_ISSUE_FILTER),
  );

  protected readonly cards = computed(() =>
    (this.view().value?.report.results ?? []).map((result) => ({
      ...result,
      headingId: `check-${result.checkId}`,
      findingsLabel:
        result.findings.length === 1 ? '1 finding' : `${result.findings.length} findings`,
      metricList: Object.entries(result.metrics).map(([key, value]) => ({ key, value })),
    })),
  );

  protected readonly rootCauses = computed(() => {
    const report = this.view().value?.report;
    return report ? rootCauseBreakdown(report) : [];
  });

  constructor() {
    // Form → URL. A new history entry per settled filter, so the back button steps through them.
    // 'manual' scroll: same page, so the router must not jump to the top while the user filters.
    effect(() => {
      const filter = this.formFilter();
      if (filter && !sameIssueFilter(filter, untracked(this.urlFilter))) {
        this.lastNavigated = filter;
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: issueFilterToParams(filter),
          scroll: 'manual',
        });
      }
    });

    // URL → form: the initial load of a shared link, and back/forward navigation. Skips the echo of
    // the page's own write, which may arrive after the user has typed further.
    effect(() => {
      const url = this.urlFilter();
      const echo = this.lastNavigated !== null && sameIssueFilter(url, this.lastNavigated);
      this.lastNavigated = null;
      if (!echo) {
        this.filters.setValue({ ...url }, { emitEvent: false });
      }
    });
  }

  protected showCheck(checkId: string): void {
    this.filters.setValue({ ...EMPTY_ISSUE_FILTER, check: checkId });
  }

  protected clearFilters(): void {
    this.filters.setValue({ ...EMPTY_ISSUE_FILTER });
    // The button disappears once the URL is clear; keep keyboard focus in the filter bar.
    this.searchInput().nativeElement.focus();
  }
}
