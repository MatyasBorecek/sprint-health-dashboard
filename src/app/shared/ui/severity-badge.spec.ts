import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Severity } from '../../domain';
import { expectNoAxeViolations } from '../../../testing/axe';
import { SeverityBadge } from './severity-badge';

function render(severity: Severity) {
  const fixture = TestBed.createComponent(SeverityBadge);
  fixture.componentRef.setInput('severity', severity);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SeverityBadge', () => {
  it.each([
    ['ok', 'OK'],
    ['warning', 'Warning'],
    ['critical', 'Critical'],
  ] as const)('shows %s as the text "%s", not by colour alone', (severity, label) => {
    expect(render(severity).textContent?.trim()).toBe(label);
  });

  it.each(['ok', 'warning', 'critical'] as const)(
    'marks %s with only its own class',
    (severity) => {
      const el = render(severity);
      const marked = ['ok', 'warning', 'critical'].filter((s) => el.classList.contains(`is-${s}`));
      expect(marked).toEqual([severity]);
      expect(el.classList.contains('severity-badge')).toBe(true);
    },
  );

  it('follows a severity change', () => {
    const fixture = TestBed.createComponent(SeverityBadge);
    fixture.componentRef.setInput('severity', 'ok');
    fixture.detectChanges();
    fixture.componentRef.setInput('severity', 'critical');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent?.trim()).toBe('Critical');
    expect(el.classList.contains('is-ok')).toBe(false);
  });

  it('has no axe violations', async () => {
    await expectNoAxeViolations(render('warning'));
  });
});
