import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { SnapshotStore } from '../../data-access/snapshot.store';
import { Issue, issuesInSprint } from '../../domain';
import { SeverityBadge } from '../../shared/ui';

@Component({
  selector: 'app-sprint-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ReactiveFormsModule, RouterLink, SeverityBadge],
  templateUrl: './sprint-page.html',
  styleUrl: './sprint-page.scss',
})
export class SprintPage {
  readonly snapshotId = input.required<string>();

  private readonly store = inject(SnapshotStore);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly data = resource({
    params: () => this.snapshotId(),
    loader: ({ params }) => this.store.loadReport(params),
  });

  protected readonly filters = this.fb.group({
    search: '',
    type: '',
    flagged: false,
  });

  private readonly search = toSignal(
    this.filters.controls.search.valueChanges.pipe(debounceTime(200), distinctUntilChanged()),
    { initialValue: '' },
  );
  private readonly type = toSignal(this.filters.controls.type.valueChanges, { initialValue: '' });
  private readonly flagged = toSignal(this.filters.controls.flagged.valueChanges, {
    initialValue: false,
  });

  protected readonly title = computed(() => {
    const value = this.data.value();
    return value ? (value.report.sprintName ?? value.snapshot.fileName) : '';
  });

  protected readonly sprintIssues = computed<readonly Issue[]>(() => {
    const value = this.data.value();
    return value ? issuesInSprint(value.snapshot.issues, value.snapshot.sprintName) : [];
  });

  protected readonly findingCounts = computed(() => {
    const counts = new Map<string, number>();
    for (const result of this.data.value()?.report.results ?? []) {
      for (const finding of result.findings) {
        counts.set(finding.issueKey, (counts.get(finding.issueKey) ?? 0) + 1);
      }
    }
    return counts;
  });

  protected readonly typeOptions = computed(() =>
    [...new Set(this.sprintIssues().map((issue) => issue.type))].sort(),
  );

  protected readonly rows = computed(() => {
    const text = this.search().trim().toLowerCase();
    const type = this.type();
    const flagged = this.flagged();
    const counts = this.findingCounts();
    return this.sprintIssues()
      .filter(
        (issue) =>
          (!text ||
            issue.key.toLowerCase().includes(text) ||
            issue.summary.toLowerCase().includes(text)) &&
          (!type || issue.type === type) &&
          (!flagged || (counts.get(issue.key) ?? 0) > 0),
      )
      .map((issue) => ({ issue, findings: counts.get(issue.key) ?? 0 }));
  });
}
