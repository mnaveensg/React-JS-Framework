'use strict';

const MAX_DIAGNOSTIC_DEPTH = 5;
const MAX_DIAGNOSTIC_KEYS = 50;

const safeString = (value) => {
  try {
    return String(value);
  } catch {
    return '[Unable to stringify value]';
  }
};

const normalizeDiagnosticValue = (value, depth = 0, seen = new WeakSet()) => {
  if (value === null) return null;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'symbol' || typeof value === 'function') return safeString(value);
  if (typeof value === 'undefined') return undefined;

  if (value instanceof Error) return normalizeError(value, seen);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '[Invalid Date]' : value.toISOString();
  if (Buffer.isBuffer(value)) return { type: 'Buffer', length: value.length };
  if (depth >= MAX_DIAGNOSTIC_DEPTH) return safeString(value);
  if (typeof value !== 'object') return safeString(value);

  if (seen.has(value)) return '[Circular]';
  seen.add(value);

  if (Array.isArray(value)) {
    const normalizedItems = value.slice(0, MAX_DIAGNOSTIC_KEYS).map((item) => normalizeDiagnosticValue(item, depth + 1, seen));
    if (value.length > MAX_DIAGNOSTIC_KEYS) normalizedItems.push(`[${value.length - MAX_DIAGNOSTIC_KEYS} more items]`);
    return normalizedItems;
  }

  const normalized = {};
  let keyCount = 0;
  for (const key of Object.keys(value)) {
    if (keyCount >= MAX_DIAGNOSTIC_KEYS) {
      normalized.__truncatedKeys = Object.keys(value).length - keyCount;
      break;
    }
    try {
      normalized[key] = normalizeDiagnosticValue(value[key], depth + 1, seen);
    } catch (propertyError) {
      normalized[key] = `[Unable to read property: ${safeString(propertyError)}]`;
    }
    keyCount += 1;
  }
  return normalized;
};

const normalizeError = (error, seen = new WeakSet()) => {
  if (error instanceof Error) {
    if (seen.has(error)) return { name: error.name, message: error.message, circular: true };
    seen.add(error);

    const diagnosticError = error;
    const normalized = {
      name: error.name || 'Error',
      message: error.message || 'Unknown error message',
      stack: typeof error.stack === 'string' ? error.stack : undefined,
      code: typeof diagnosticError.code === 'string' ? diagnosticError.code : undefined,
      number: typeof diagnosticError.number === 'number' ? diagnosticError.number : undefined,
      errno: typeof diagnosticError.errno === 'string' || typeof diagnosticError.errno === 'number' ? diagnosticError.errno : undefined,
      syscall: typeof diagnosticError.syscall === 'string' ? diagnosticError.syscall : undefined,
      hostname: typeof diagnosticError.hostname === 'string' ? diagnosticError.hostname : undefined,
      address: typeof diagnosticError.address === 'string' ? diagnosticError.address : undefined,
      port: typeof diagnosticError.port === 'number' ? diagnosticError.port : undefined,
      path: typeof diagnosticError.path === 'string' ? diagnosticError.path : undefined,
    };

    if (Object.prototype.hasOwnProperty.call(error, 'cause') && error.cause !== undefined) {
      normalized.cause = normalizeDiagnosticValue(error.cause, 0, seen);
    }
    if (Array.isArray(diagnosticError.errors) && diagnosticError.errors.length > 0) {
      normalized.errors = diagnosticError.errors.slice(0, MAX_DIAGNOSTIC_KEYS).map((item) => normalizeError(item, seen));
      if (diagnosticError.errors.length > MAX_DIAGNOSTIC_KEYS) normalized.errors.push({ name: 'AggregateError', message: `${diagnosticError.errors.length - MAX_DIAGNOSTIC_KEYS} more errors` });
    }

    for (const key of Object.keys(error)) {
      if (!Object.prototype.hasOwnProperty.call(normalized, key)) {
        normalized[key] = normalizeDiagnosticValue(error[key], 0, seen);
      }
    }
    return normalized;
  }

  if (typeof error === 'string') return { name: 'ThrownValue', message: error };
  if (typeof error === 'undefined' || error === null) return { name: 'UnknownError', message: 'Unknown error with no value' };

  const diagnosticValue = normalizeDiagnosticValue(error);
  return {
    name: 'ThrownValue',
    message: typeof diagnosticValue === 'string' ? diagnosticValue : 'A non-Error value was thrown',
    value: diagnosticValue,
  };
};

module.exports = { normalizeError, normalizeDiagnosticValue };
