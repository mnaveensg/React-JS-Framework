import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { normalizeError, normalizeDiagnosticValue } = require('../src/logging/errorDetails');

describe('error diagnostics', () => {
  it('captures Error metadata, cause and stack', () => {
    const cause = new Error('connection refused');
    cause.code = 'ECONNREFUSED';
    const error = new Error('request failed', { cause });

    const normalized = normalizeError(error);

    expect(normalized).toMatchObject({
      name: 'Error',
      message: 'request failed',
      cause: { name: 'Error', message: 'connection refused', code: 'ECONNREFUSED' },
    });
    expect(normalized.stack).toContain('request failed');
  });

  it('captures thrown non-Error values', () => {
    expect(normalizeError('cache unavailable')).toEqual({ name: 'ThrownValue', message: 'cache unavailable' });
    expect(normalizeError(undefined)).toEqual({ name: 'UnknownError', message: 'Unknown error with no value' });
  });

  it('handles circular values and aggregates', () => {
    const circular = {};
    circular.self = circular;

    expect(normalizeDiagnosticValue(circular)).toEqual({ self: '[Circular]' });

    const aggregate = new AggregateError([new Error('first'), new Error('second')], 'multiple failures');
    expect(normalizeError(aggregate)).toMatchObject({
      name: 'AggregateError',
      message: 'multiple failures',
      errors: [
        { name: 'Error', message: 'first' },
        { name: 'Error', message: 'second' },
      ],
    });
  });
});
