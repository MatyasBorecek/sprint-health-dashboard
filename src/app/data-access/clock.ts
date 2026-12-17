import { InjectionToken } from '@angular/core';

/** Single source of "now". Domain code never calls `new Date()`; services read it from here. */
export const CLOCK = new InjectionToken<() => Date>('CLOCK', {
  providedIn: 'root',
  factory: () => () => new Date(),
});

/** Single source of ids. Tests override it for deterministic ids. */
export const ID_GENERATOR = new InjectionToken<() => string>('ID_GENERATOR', {
  providedIn: 'root',
  factory: () => () => crypto.randomUUID(),
});
