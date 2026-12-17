import { computed, signal } from '@angular/core';
import { vi } from 'vitest';
import type { FieldCandidates, ImportPreview, SnapshotReport } from '../app/data-access';
import { DEFAULT_HEALTH_CONFIG, HealthConfig, SnapshotMeta } from '../app/domain';

/** A stored import's list entry; override what the test is about. */
export function aSnapshotMeta(overrides: Partial<SnapshotMeta> = {}): SnapshotMeta {
  return {
    id: 's1',
    importedAt: '2026-01-01T10:00:00.000Z',
    fileName: 'a.json',
    format: 'jira-json',
    sprintName: 'Sprint 41',
    warnings: [],
    issueCount: 5,
    ...overrides,
  };
}

export function anImportPreview(overrides: Partial<ImportPreview> = {}): ImportPreview {
  return {
    format: 'jira-json',
    issues: [],
    sprintNames: ['Sprint 41', 'Sprint 42'],
    warnings: [],
    suggestedSprint: 'Sprint 42',
    ...overrides,
  };
}

/**
 * In-memory stand-in for `SnapshotStore` in component specs: signals you can set, `vi.fn()` methods
 * whose writes update the signals like the real store does.
 */
export function aSnapshotStoreStub(
  init: { snapshots?: SnapshotMeta[]; config?: HealthConfig; report?: SnapshotReport } = {},
) {
  const list = signal<SnapshotMeta[] | undefined>(init.snapshots ?? []);
  const listError = signal<unknown>(undefined);
  const config = signal<HealthConfig | undefined>(init.config ?? DEFAULT_HEALTH_CONFIG);
  const version = signal(0);
  const bump = () => version.update((v) => v + 1);
  return {
    /** Like a `resource()`: set `error` to put it in the error state, where `value()` throws. */
    snapshots: {
      list,
      error: listError,
      isLoading: signal(false),
      hasValue: () => listError() === undefined && list() !== undefined,
      value: () => {
        if (listError() !== undefined) {
          throw new Error('Resource is in the error state');
        }
        return list();
      },
    },
    config: { value: config, hasValue: () => config() !== undefined },
    latest: computed(() => (listError() === undefined ? (list()?.[0] ?? null) : null)),
    version: version.asReadonly(),
    loadPreview: vi.fn(async (): Promise<ImportPreview> => anImportPreview()),
    loadFieldCandidates: vi.fn(async (): Promise<FieldCandidates> => ({
      storyPoints: [],
      sprint: [],
    })),
    importFile: vi.fn(async () => ({ id: 'new-id' })),
    loadReport: vi.fn(async (): Promise<SnapshotReport | undefined> => init.report),
    delete: vi.fn(async (id: string) => {
      list.update((l) => l?.filter((s) => s.id !== id));
      bump();
    }),
    saveConfig: vi.fn(async (c: HealthConfig) => {
      config.set(c);
      bump();
    }),
    resetConfig: vi.fn(async () => {
      config.set(DEFAULT_HEALTH_CONFIG);
      bump();
    }),
    clearAll: vi.fn(async () => {
      list.set([]);
      config.set(DEFAULT_HEALTH_CONFIG);
      bump();
    }),
  };
}

export type SnapshotStoreStub = ReturnType<typeof aSnapshotStoreStub>;
