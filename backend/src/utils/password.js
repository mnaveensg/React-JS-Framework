'use strict';

const bcrypt = require('bcryptjs');
const { env } = require('../config/env');

const hashPassword = (plain) => bcrypt.hash(plain, env.BCRYPT_COST);

const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

// Compared when the username does not exist so response time does not reveal valid usernames.
const DUMMY_HASH = bcrypt.hashSync('timing-equalisation-only', env.BCRYPT_COST);
const verifyAgainstDummy = (plain) => bcrypt.compare(plain, DUMMY_HASH);

module.exports = {
  hashPassword,
  verifyPassword,
  verifyAgainstDummy,
};
