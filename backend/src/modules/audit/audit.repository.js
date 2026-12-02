'use strict';

const { env } = require('../../config/env');
const { execute, onCommit, p, query } = require('../../db/database');
const { memoryPage, memoryStore, nextMemoryId } = require('../../db/memoryStore');
const { auditLogger } = require('../../logging/logger');
const { getActor, getContext } = require('../../logging/requestContext');
const { toPrefixPattern } = require('../../utils/text');

const MAX_AUDIT_PAYLOAD_CHARS = 20_000;

const SQL = {
  insert: `
    INSERT INTO dbo.AuditLogs (EntityType, EntityId, Action, OldValues, NewValues, PerformedBy, IpAddress, RequestId)
    VALUES (@entityType, @entityId, @action, @oldValues, @newValues, @performedBy, @ipAddress, @requestId)`,

  list: `
    SELECT TOP (@limit)
      a.AuditId AS id, a.EntityType AS entityType, a.EntityId AS entityId, a.Action AS action,
      a.OldValues AS oldValues, a.NewValues AS newValues, a.PerformedBy AS performedBy,
      a.PerformedAt AS performedAt, a.IpAddress AS ipAddress, a.RequestId AS requestId
    FROM dbo.AuditLogs a
    WHERE (@cursor IS NULL OR a.AuditId < @cursor)
      AND (@entityType IS NULL OR a.EntityType = @entityType)
      AND (@action IS NULL OR a.Action = @action)
      AND (@performedBy IS NULL OR a.PerformedBy LIKE @performedBy ESCAPE '\\')
    ORDER BY a.AuditId DESC
    OPTION (RECOMPILE)`,
};

const serialise = (value) => {
  if (value === undefined || value === null) return null;
  return JSON.stringify(value).slice(0, MAX_AUDIT_PAYLOAD_CHARS);
};

/**
 * Writes the audit row in the caller's transaction (all-or-nothing with the change itself) and, only after commit,
 * the matching line to logs/audit-DATE.log. Never pass secrets in old/new values.
 */
const recordAudit = async (entry, tx) => {
  const actor = getActor();
  const context = getContext();
  if (env.DB_ENABLED) {
    await execute(
      SQL.insert,
      {
        entityType: p.text(entry.entityType, 50),
        entityId: p.text(String(entry.entityId), 50),
        action: p.text(entry.action, 20),
        oldValues: p.textMax(serialise(entry.oldValues)),
        newValues: p.textMax(serialise(entry.newValues)),
        performedBy: p.text(actor.username, 100),
        ipAddress: p.text(context?.ip ?? null, 45),
        requestId: p.text(context?.requestId ?? null, 64),
      },
      tx,
    );
  } else {
    memoryStore.auditLogs.push({
      id: nextMemoryId('audit'),
      entityType: entry.entityType,
      entityId: String(entry.entityId),
      action: entry.action,
      oldValues: serialise(entry.oldValues),
      newValues: serialise(entry.newValues),
      performedBy: actor.username,
      performedAt: new Date(),
      ipAddress: context?.ip ?? null,
      requestId: context?.requestId ?? null,
    });
  }

  const writeFileLine = () => {
    auditLogger.info(`${entry.entityType}.${entry.action}`, {
      entityType: entry.entityType,
      entityId: entry.entityId,
      action: entry.action,
      performedBy: actor.username,
      oldValues: entry.oldValues,
      newValues: entry.newValues,
    });
  };

  if (tx) {
    onCommit(tx, writeFileLine);
  } else {
    writeFileLine();
  }
};

const listAuditLogs = (filters) => {
  if (!env.DB_ENABLED) {
    const performedBy = filters.performedBy?.toLowerCase();
    const rows = memoryStore.auditLogs
      .filter((item) => !filters.entityType || item.entityType === filters.entityType)
      .filter((item) => !filters.action || item.action === filters.action)
      .filter((item) => !performedBy || item.performedBy.toLowerCase().startsWith(performedBy))
      .sort((a, b) => Number(b.id) - Number(a.id));
    return Promise.resolve(memoryPage(rows, filters));
  }
  return query(SQL.list, {
    cursor: p.bigint(filters.cursor ?? null),
    limit: p.int(filters.limit + 1),
    entityType: p.text(filters.entityType ?? null, 50),
    action: p.text(filters.action ?? null, 20),
    performedBy: p.text(filters.performedBy ? toPrefixPattern(filters.performedBy) : null, 102),
  });
};

module.exports = {
  recordAudit,
  listAuditLogs,
};
