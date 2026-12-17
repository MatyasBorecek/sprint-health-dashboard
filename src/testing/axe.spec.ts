import { afterEach, describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from './axe';

function mount(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return host;
}

describe('expectNoAxeViolations', () => {
  afterEach(() => document.body.replaceChildren());

  it('passes accessible markup', async () => {
    await expectNoAxeViolations(mount('<label for="q">Search</label><input id="q" />'));
  });

  it('fails on an unlabelled form field and names the rule', async () => {
    const root = mount('<input id="q" />');
    await expect(expectNoAxeViolations(root)).rejects.toThrow(/label/);
  });

  it('skips page-level landmark rules for a component fragment', async () => {
    await expectNoAxeViolations(mount('<p>Outside any landmark</p>'));
  });
});
