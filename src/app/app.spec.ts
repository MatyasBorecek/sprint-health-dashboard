import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { SnapshotStore } from './data-access';
import { signal } from '@angular/core';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: SnapshotStore, useValue: { latest: signal(null) } },
      ],
    }).compileComponents();
  });

  it('renders the main navigation', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const nav = (fixture.nativeElement as HTMLElement).querySelector('nav[aria-label="Main"]');
    expect(nav?.textContent).toContain('Import');
    expect(nav?.textContent).toContain('Trends');
  });

  it('links the latest import when there is one', async () => {
    TestBed.overrideProvider(SnapshotStore, {
      useValue: { latest: signal({ id: 'snap-1', sprintName: 'Sprint 42', fileName: 'e.json' }) },
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const link = (fixture.nativeElement as HTMLElement).querySelector('a[href="/sprints/snap-1"]');
    expect(link?.textContent).toContain('Sprint 42');
  });
});
