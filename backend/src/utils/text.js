'use strict';

const { createHash, createHmac, randomUUID } = require('node:crypto');

const sha256Hex = (value) => createHash('sha256').update(value).digest('hex');

const hmacSha256Hex = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');

const newId = () => randomUUID();

/** Escapes LIKE wildcards so user input is matched literally, then appends the prefix wildcard (index-friendly search). */
const toPrefixPattern = (search) => `${search.replace(/[\\%_[]/g, (char) => `\\${char}`)}%`;

module.exports = {
  sha256Hex,
  hmacSha256Hex,
  newId,
  toPrefixPattern,
};
