import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AppDriver,
  appProviders,
  importFixture,
  previewFixture,
  startApp,
  stopAppAndDeleteDb,
} from '../testing/app-driver';
import { expectReadableContrast, svgTextContrast } from '../testing/contrast';

/**
 * Colour contrast of every screen, measured by axe in a real browser: the dark design tokens of
 * src/styles.scss, the self-hosted fonts and the real layout. This replaces re-checking the
 * contrast table in docs/ARCHITECTURE.md by hand for what is actually on screen.
 */
describe('App colour contrast (browser)', () => {
  let dbName: string;
  let app: AppDriver;

  beforeEach(async () => {
    dbName = `contrast-test-${crypto.randomUUID()}`;
    TestBed.configureTestingModule({ providers: appProviders(dbName) });
    app = await startApp();
  });

  afterEach(() => stopAppAndDeleteDb(dbName));

  it('paints the page with the dark design tokens', async () => {
    await app.go('/import', 'Import');
    const body = getComputedStyle(document.body);

    expect(body.getPropertyValue('--bg').trim()).toBe('#0b0c0a');
    expect(body.backgroundColor).toBe('rgb(11, 12, 10)');
    expect(body.fontFamily).toContain('Archivo Variable');
  });

  it('keeps text readable on the empty import screen', async () => {
    await app.go('/', 'Import');
    expect(app.el.textContent).toContain('No imports yet.');

    await expectReadableContrast();
  });

  it('keeps text readable on the import screen with a stored import', async () => {
    await importFixture(app);
    await app.go('/import', 'Import');
    await app.until(() => app.el.textContent!.includes('Sprint 42'), 'the stored import');

    await expectReadableContrast();
  });

  it('keeps text readable on the import preview', async () => {
    await previewFixture(app);

    await expectReadableContrast();
  });

  it('keeps text readable on the sprint report and its severity badges', async () => {
    await importFixture(app);
    expect(app.el.querySelectorAll('app-severity-badge').length).toBeGreaterThan(0);

    await expectReadableContrast();
  });

  it('keeps text readable on a ticket', async () => {
    await importFixture(app);
    const finding = app.el.querySelector<HTMLAnchorElement>('a[href^="/sprints/snap-1/SHD-"]')!;
    await app.go(finding.getAttribute('href')!, finding.textContent!.trim());

    await expectReadableContrast();
  });

  it('keeps text readable on the trends charts', async () => {
    await importFixture(app);
    await importFixture(app, 'snap-2');
    await app.go('/trends', 'Trends');
    await app.until(() => app.el.querySelector('app-line-chart') !== null, 'a chart');

    await expectReadableContrast();
  });

  it('measures chart text against the background under its chart', () => {
    const host = document.createElement('div');
    host.style.background = '#0b0c0a';
    host.innerHTML =
      '<svg><text fill="#a2a99c">7</text><g opacity="0.5"><text fill="#a2a99c">7</text></g></svg>';
    document.body.append(host);
    try {
      const [plain, faded] = host.querySelectorAll('text');
      // --text-muted on --bg is 8.11 : 1 by the WCAG formula; at half opacity it mixes into --bg: 2.81 : 1.
      expect(svgTextContrast(plain)).toBeCloseTo(8.1138, 3);
      expect(svgTextContrast(faded)).toBeCloseTo(2.805, 3);
    } finally {
      host.remove();
    }
  });

  it('keeps text readable on the not-found message', async () => {
    await app.go('/sprints/snap-404', 'Import not found');

    await expectReadableContrast();
  });
});
