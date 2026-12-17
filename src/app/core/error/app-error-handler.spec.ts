import { TestBed } from '@angular/core/testing';
import { computed } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppErrorHandler, UNEXPECTED_ERROR_MESSAGE } from './app-error-handler';

describe('AppErrorHandler', () => {
  let handler: AppErrorHandler;
  let log: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    handler = TestBed.inject(AppErrorHandler);
  });

  afterEach(() => log.mockRestore());

  it('has no message before anything goes wrong', () => {
    expect(handler.lastMessage()).toBeNull();
  });

  it('logs the error to the console', () => {
    const error = new Error('boom');
    handler.handleError(error);
    expect(log).toHaveBeenCalledWith(error);
  });

  it('shows a generic message instead of the error text', () => {
    handler.handleError(new Error('SHD-1 secret summary'));
    expect(handler.lastMessage()).toBe(UNEXPECTED_ERROR_MESSAGE);
    expect(handler.lastMessage()).not.toContain('SHD-1');
  });

  it('clears the message when dismissed', () => {
    handler.handleError(new Error('boom'));
    handler.dismiss();
    expect(handler.lastMessage()).toBeNull();
  });

  it('shows the message again for the next error after a dismissal', () => {
    handler.handleError(new Error('first'));
    handler.dismiss();
    handler.handleError(new Error('second'));
    expect(handler.lastMessage()).toBe(UNEXPECTED_ERROR_MESSAGE);
  });

  it('accepts an error reported from inside a reactive context', () => {
    const reading = computed(() => {
      handler.handleError(new Error('thrown while computing'));
      return 1;
    });
    expect(reading()).toBe(1);
    expect(handler.lastMessage()).toBe(UNEXPECTED_ERROR_MESSAGE);
  });
});
