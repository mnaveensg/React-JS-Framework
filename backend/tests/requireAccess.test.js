import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { requireAccess, requireAnyAccess } = require('../src/middleware/requireAccess');
const { AppError } = require('../src/utils/AppError');

const requestWith = (permissions) => ({ auth: permissions ? { permissions } : undefined, method: 'GET', originalUrl: '/x' });

const run = (middleware, req) => {
  const next = vi.fn();
  middleware(req, {}, next);
  return next;
};

describe('requireAccess', () => {
  it('rejects unauthenticated requests with 401', () => {
    expect(() => run(requireAccess('users', 'read'), requestWith(null))).toThrowError(AppError);
  });

  it('allows read when granted', () => {
    const next = run(requireAccess('users', 'read'), requestWith({ users: { read: true, write: false } }));
    expect(next).toHaveBeenCalledOnce();
  });

  it('denies write when only read is granted', () => {
    try {
      run(requireAccess('users', 'write'), requestWith({ users: { read: true, write: false } }));
      expect.unreachable();
    } catch (error) {
      expect(error.statusCode).toBe(403);
    }
  });

  it('denies screens that were never granted', () => {
    expect(() => run(requireAccess('roles', 'read'), requestWith({ users: { read: true, write: true } }))).toThrowError(AppError);
  });

  it('requireAnyAccess passes when any one screen is granted', () => {
    const next = run(requireAnyAccess(['dashboard', 'overview'], 'read'), requestWith({ overview: { read: true, write: false } }));
    expect(next).toHaveBeenCalledOnce();
  });
});
