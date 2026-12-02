'use strict';

const path = require('node:path');
const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const { env } = require('../config/env');
const { getContext } = require('./requestContext');
const { normalizeError } = require('./errorDetails');

const SENSITIVE_KEYS = /pass(word)?|secret|token|authorization|cookie|hash/i;
const MAX_REDACT_DEPTH = 5;

const redact = (value, depth = 0, seen = new WeakSet()) => {
  if (depth > MAX_REDACT_DEPTH || value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Error) {
    return normalizeError(value);
  }
  if (value instanceof Date) {
    return value;
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);
  if (Array.isArray(value)) {
    return value.map((item) => redact(item, depth + 1, seen));
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, SENSITIVE_KEYS.test(key) ? '[REDACTED]' : redact(item, depth + 1, seen)]),
  );
};

// Every line carries who/what/when: ISO timestamp from the timestamp format, user and request from the async context.
const withRequestContext = winston.format((info) => {
  const context = getContext();
  if (context) {
    info.requestId = context.requestId;
    info.userId = context.userId;
    info.username = context.username;
    info.ip = context.ip;
  }
  return info;
});

// Mutates in place: winston keeps its internal LEVEL/MESSAGE symbols on the same object.
const withRedaction = winston.format((info) => {
  for (const key of Object.keys(info)) {
    if (key === 'level' || key === 'message' || key === 'timestamp') continue;
    if (key === 'error') {
      info[key] = normalizeError(info[key]);
    } else {
      info[key] = SENSITIVE_KEYS.test(key) ? '[REDACTED]' : redact(info[key]);
    }
  }
  return info;
});

const baseFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  withRequestContext(),
  withRedaction(),
  winston.format.json(),
);

const rotatingFile = (prefix, level) =>
  new DailyRotateFile({
    dirname: path.resolve(env.LOG_DIR),
    filename: `${prefix}-%DATE%.log`,
    datePattern: 'YYYY-MM-DD',
    zippedArchive: true,
    maxFiles: `${env.LOG_RETENTION_DAYS}d`,
    level,
  });

const attachTransportDiagnostics = (transport, transportName) => {
  transport.on('error', (error) => {
    const diagnostic = normalizeError(error);
    try {
      process.stderr.write(`[LOG_TRANSPORT_ERROR] ${transportName} ${JSON.stringify(diagnostic)}\n`);
    } catch {
      process.stderr.write(`[LOG_TRANSPORT_ERROR] ${transportName} ${diagnostic.name}: ${diagnostic.message}\n`);
    }
  });
  return transport;
};

const consoleFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  withRequestContext(),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, username, requestId, ...meta }) => {
    const who = username ? ` [${String(username)}]` : '';
    const request = requestId ? ` (${String(requestId).slice(0, 8)})` : '';
    const rest = Object.keys(redact(meta)).length ? ` ${JSON.stringify(redact(meta))}` : '';
    return `${String(timestamp)} ${level}${who}${request} ${String(message)}${rest}`;
  }),
);

const isTest = env.NODE_ENV === 'test';
const FLUSH_TIMEOUT_MS = 2000;

/** Application log: operational steps, warnings and errors. Files: logs/app-DATE.log and logs/error-DATE.log. */
const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  format: baseFormat,
  silent: isTest,
  transports: [
    attachTransportDiagnostics(rotatingFile('app', env.LOG_LEVEL), 'app-file'),
    attachTransportDiagnostics(rotatingFile('error', 'error'), 'error-file'),
    attachTransportDiagnostics(new winston.transports.Console({ format: consoleFormat }), 'console'),
  ],
});

/** Business audit trail: who did what to which record. File: logs/audit-DATE.log (the DB copy lives in dbo.AuditLogs). */
const auditLogger = winston.createLogger({
  level: 'info',
  format: baseFormat,
  silent: isTest,
  transports: [attachTransportDiagnostics(rotatingFile('audit', 'info'), 'audit-file')],
});

const flushLoggers = () =>
  new Promise((resolve) => {
    setTimeout(resolve, FLUSH_TIMEOUT_MS); // never let a stuck transport block process exit
    let pending = 2;
    const done = () => {
      pending -= 1;
      if (pending === 0) resolve();
    };
    logger.on('finish', done);
    auditLogger.on('finish', done);
    logger.end();
    auditLogger.end();
  });

module.exports = {
  logger,
  auditLogger,
  flushLoggers,
};
