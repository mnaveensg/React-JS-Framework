import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createUserBodySchema, passwordSchema, updateUserBodySchema } = require('../src/modules/users/users.schemas');
const { saveScreenAccessBodySchema } = require('../src/modules/screenAccess/screenAccess.schemas');
const { bigintPageQuerySchema, intPageQuerySchema, toPage } = require('../src/db/pagination');
const { toPrefixPattern } = require('../src/utils/text');

const validUser = {
  username: 'jane.doe',
  password: 'Str0ngPassword',
  fullName: 'Jane Doe',
  email: 'Jane@Example.com',
  departmentId: 1,
  roleId: 2,
};

describe('password policy', () => {
  it('accepts a strong password', () => {
    expect(passwordSchema.safeParse('Str0ngPassword').success).toBe(true);
  });

  it.each(['short1A', 'alllowercase123', 'ALLUPPERCASE123', 'NoDigitsHereAtAll'])('rejects %s', (password) => {
    expect(passwordSchema.safeParse(password).success).toBe(false);
  });

  it('rejects passwords longer than bcrypt can hash', () => {
    expect(passwordSchema.safeParse(`Aa1${'x'.repeat(80)}`).success).toBe(false);
  });
});

describe('user schemas', () => {
  it('normalises email and defaults isActive', () => {
    const parsed = createUserBodySchema.parse(validUser);
    expect(parsed.email).toBe('jane@example.com');
    expect(parsed.isActive).toBe(true);
  });

  it('rejects unsafe usernames', () => {
    expect(createUserBodySchema.safeParse({ ...validUser, username: "x'; DROP TABLE Users;--" }).success).toBe(false);
  });

  it('does not allow the username to be changed on update', () => {
    const parsed = updateUserBodySchema.parse({ ...validUser, password: undefined });
    expect('username' in parsed).toBe(false);
  });
});

describe('screen access schema', () => {
  it('treats write as implying read', () => {
    const parsed = saveScreenAccessBodySchema.parse({ permissions: [{ screenId: 1, canRead: false, canWrite: true }] });
    expect(parsed.permissions[0]).toMatchObject({ canRead: true, canWrite: true });
  });

  it('rejects duplicate screens', () => {
    const permission = { screenId: 1, canRead: true, canWrite: false };
    expect(saveScreenAccessBodySchema.safeParse({ permissions: [permission, permission] }).success).toBe(false);
  });
});

describe('pagination', () => {
  it('applies defaults and caps the page size', () => {
    expect(intPageQuerySchema.parse({}).limit).toBe(30);
    expect(intPageQuerySchema.safeParse({ limit: '1000' }).success).toBe(false);
  });

  it('rejects non numeric bigint cursors', () => {
    expect(bigintPageQuerySchema.safeParse({ cursor: '1; DROP TABLE x' }).success).toBe(false);
  });

  it('returns a cursor only when more rows exist', () => {
    const rows = [{ id: 5 }, { id: 4 }, { id: 3 }];
    expect(toPage(rows, 2)).toEqual({ items: [{ id: 5 }, { id: 4 }], nextCursor: '4' });
    expect(toPage(rows, 3).nextCursor).toBeNull();
    expect(toPage([], 3)).toEqual({ items: [], nextCursor: null });
  });
});

describe('toPrefixPattern', () => {
  it('escapes LIKE wildcards and appends the prefix wildcard', () => {
    expect(toPrefixPattern('50%_[a]')).toBe('50\\%\\_\\[a]%');
  });
});
