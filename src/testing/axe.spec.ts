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

  it('checks page-level rules for a whole page', async () => {
    const root = mount('<p>Outside any landmark</p>');
    await expect(expectNoAxeViolations(root, { page: true })).rejects.toThrow(/landmark/);
  });

  it('flags a page without an h1', async () => {
    const root = mount(
      '<a href="#main">Skip to content</a><header><nav aria-label="Main"><a href="/">Home</a></nav></header>' +
        '<main id="main" tabindex="-1"><h2>Not the title</h2></main>',
    );
    await expect(expectNoAxeViolations(root, { page: true })).rejects.toThrow(
      /page-has-heading-one/,
    );
  });

  it('does not ask a component fragment for a main landmark', async () => {
    await expectNoAxeViolations(mount('<section aria-label="Card"><h2>Card</h2></section>'));
  });

  it('passes a page with a skip link, landmarks and one heading', async () => {
    const root = mount(
      '<a href="#main">Skip to content</a><header><nav aria-label="Main"><a href="/">Home</a></nav></header>' +
        '<main id="main" tabindex="-1"><h1>Title</h1></main>',
    );
    await expectNoAxeViolations(root, { page: true });
  });
});
