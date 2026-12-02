import { describe, expect, it } from 'vitest';
import { ApiError, toApiError } from './errors';
import { formatNumber, getInitials, prettyJson } from './format';

describe('toApiError', () => {
  it('passes ApiError through unchanged', () => {
    const original = new ApiError(409, 'DUPLICATE', 'exists');
    expect(toApiError(original)).toBe(original);
  });

  it('wraps unknown values', () => {
    const wrapped = toApiError(new Error('boom'));
    expect(wrapped).toBeInstanceOf(ApiError);
    expect(wrapped.message).toBe('boom');
  });

  it('exposes field errors keyed by path', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'invalid', [{ path: 'email', message: 'bad email' }]);
    expect(error.fieldErrors).toEqual({ email: 'bad email' });
  });
});

describe('format helpers', () => {
  it('builds up to two initials', () => {
    expect(getInitials('Jane Mary Doe')).toBe('JM');
    expect(getInitials('')).toBe('');
  });

  it('pretty prints JSON and tolerates invalid input', () => {
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyJson('not json')).toBe('not json');
    expect(prettyJson(null)).toBe('');
  });

  it('formats numbers by locale', () => {
    expect(formatNumber(1234567, 'en')).toBe('1,234,567');
  });
});
