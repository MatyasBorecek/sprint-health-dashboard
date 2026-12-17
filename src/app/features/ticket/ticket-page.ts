import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { settledView } from '../../core/resource/settled-view';
import { SnapshotStore } from '../../data-access/snapshot.store';
import {
  adjacentKeys,
  EMPTY_ISSUE_FILTER,
  filterIssueRows,
  HEALTH_CHECKS,
  issueFilterFromParams,
  issueFilterToParams,
  sameIssueFilter,
  sprintIssueRows,
} from '../../domain';
import { SeverityBadge } from '../../shared/ui';

const CHECK_IDS = HEALTH_CHECKS.map((check) => check.id);

@Component({
  selector: 'app-ticket-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, SeverityBadge],
  templateUrl: './ticket-page.html',
  styleUrl: './ticket-page.scss',
})
export class TicketPage {
  readonly snapshotId = input.required<string>();
  readonly key = input.required<string>();
  /** Filter of the sprint list this ticket was opened from (query params, as on the sprint page). */
  readonly q = input<unknown>();
  readonly type = input<unknown>();
  readonly severity = input<unknown>();
  readonly check = input<unknown>();

  private readonly store = inject(SnapshotStore);

  /**
   * Keyed on the store version too, defensively: no write happens while this page is mounted today
   * (writes are on the import screen), but a later one must not leave stale findings on screen.
   */
  private readonly data = resource({
    params: () => ({ id: this.snapshotId(), version: this.store.version() }),
    loader: ({ params }) => this.store.loadReport(params.id),
  });
  /** What the template shows; a reload for the same snapshot keeps the ticket and focus. */
  protected readonly view = settledView(this.data, this.snapshotId);

  protected readonly issue = computed(() =>
    this.view().value?.snapshot.issues.find((issue) => issue.key === this.key()),
  );

  protected readonly children = computed(() =>
    (this.view().value?.snapshot.issues ?? []).filter((issue) => issue.parentKey === this.key()),
  );

  protected readonly findings = computed(() =>
    (this.view().value?.report.results ?? []).flatMap((result) =>
      result.findings
        .filter((finding) => finding.issueKey === this.key())
        .map((finding) => ({ title: result.title, finding })),
    ),
  );

  private readonly filter = computed(() =>
    issueFilterFromParams(
      { q: this.q(), type: this.type(), severity: this.severity(), check: this.check() },
      CHECK_IDS,
    ),
  );

  /** Carried on every link back to the sprint or to another ticket, so the list context survives. */
  protected readonly filterParams = computed(() => issueFilterToParams(this.filter()));
  protected readonly isFiltered = computed(
    () => !sameIssueFilter(this.filter(), EMPTY_ISSUE_FILTER),
  );
  protected readonly listName = computed(() => (this.isFiltered() ? 'filtered' : 'sprint'));
  protected readonly positionNoun = computed(() =>
    this.isFiltered() ? 'filtered issues' : 'issues',
  );

  /** Previous/next issue of the sprint table as filtered, in table order. */
  protected readonly adjacent = computed(() => {
    const value = this.view().value;
    const rows = value
      ? filterIssueRows(sprintIssueRows(value.snapshot, value.report), this.filter())
      : [];
    return adjacentKeys(
      rows.map((row) => row.issue.key),
      this.key(),
    );
  });
}
