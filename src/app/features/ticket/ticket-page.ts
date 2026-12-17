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
import { SnapshotStore } from '../../data-access/snapshot.store';
import { SeverityBadge } from '../../shared/ui';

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

  private readonly store = inject(SnapshotStore);

  protected readonly data = resource({
    params: () => this.snapshotId(),
    loader: ({ params }) => this.store.loadReport(params),
  });

  protected readonly issue = computed(() =>
    this.data.value()?.snapshot.issues.find((issue) => issue.key === this.key()),
  );

  protected readonly children = computed(() =>
    (this.data.value()?.snapshot.issues ?? []).filter((issue) => issue.parentKey === this.key()),
  );

  protected readonly findings = computed(() =>
    (this.data.value()?.report.results ?? []).flatMap((result) =>
      result.findings
        .filter((finding) => finding.issueKey === this.key())
        .map((finding) => ({ title: result.title, finding })),
    ),
  );
}
