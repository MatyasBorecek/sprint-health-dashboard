// Regenerates the README screenshots in docs/screenshots from the synthetic sample export.
// Needs a running dev server (npm start) and Playwright's Chromium (npm run test:browser:install).
// Usage: npm run screenshots [-- http://localhost:4200]
//
// The browser profile is fresh, so the app starts empty. Two earlier, "worse" variants of the sample are
// imported first so the trend charts have a history; the sample itself is imported last.
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:4200';
const out = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));
const sample = JSON.parse(
  await readFile(new URL('../public/samples/sprint-export.json', import.meta.url), 'utf8'),
);
await mkdir(out, { recursive: true });

/**
 * The sample as it might have looked earlier in Sprint 42: `n` more stories still waiting for approval and
 * `n` bugs without a root-cause label.
 */
function earlierExport(n) {
  const copy = structuredClone(sample);
  const inSprint42 = ({ fields }) => fields.customfield_10020?.some((s) => s.name === 'Sprint 42');
  const sprint = copy.issues.filter(inSprint42);
  const approved = sprint.filter(
    ({ fields }) => fields.issuetype.name === 'Story' && fields.status.statusCategory.key !== 'new',
  );
  for (const { fields } of approved.slice(0, n)) {
    fields.status = { name: 'Waiting for Approval', statusCategory: { key: 'new' } };
    fields.resolutiondate = null;
  }
  const causes = sprint.filter(({ fields }) =>
    fields.labels.some((l) => l.startsWith('root-cause:')),
  );
  for (const { fields } of causes.slice(0, n)) {
    fields.labels = fields.labels.filter((l) => !l.startsWith('root-cause:'));
  }
  return Buffer.from(JSON.stringify(copy));
}

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  colorScheme: 'dark',
  reducedMotion: 'reduce',
});

async function shot(name, heading) {
  await page.getByRole('heading', { level: 1, name: heading }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}${name}.png` });
  console.log(`docs/screenshots/${name}.png`);
}

for (const n of [4, 2]) {
  await page.goto(`${base}/import`);
  await page.getByLabel(/jira export/i).setInputFiles({
    name: 'sprint-export.json',
    mimeType: 'application/json',
    buffer: earlierExport(n),
  });
  await page.getByRole('heading', { name: 'Preview' }).waitFor();
  await page.getByRole('button', { name: 'Save import' }).click();
  await page.waitForURL(/\/sprints\/[^/]+$/);
}

await page.goto(`${base}/import`);
await page.getByRole('button', { name: 'Load sample data' }).click();
await page.getByRole('heading', { name: 'Preview' }).waitFor();
await shot('import', /import/i);
await page.getByRole('button', { name: 'Save import' }).click();
await page.waitForURL(/\/sprints\/[^/]+$/);
await shot('sprint', /./);

await page.locator('table a').first().click();
await page.waitForURL(/\/sprints\/[^/]+\/SHD-\d+$/);
await shot('ticket', /SHD-\d+/);

await page.getByRole('link', { name: 'Trends' }).click();
await page.waitForURL(/\/trends/);
await shot('trends', /trend/i);

await browser.close();
