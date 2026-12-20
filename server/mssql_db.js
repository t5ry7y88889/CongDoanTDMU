// Backward-compatible barrel re-exporting modular repositories (Task 3)
const connection = require('./repositories/connection');
const articles = require('./repositories/articles.repo');
const documents = require('./repositories/documents.repo');
const org = require('./repositories/org.repo');
const users = require('./repositories/users.repo');
const portal = require('./repositories/portal.repo');

module.exports = {
  sqlConfig: connection.sqlConfig,
  isMssqlConnected: connection.isMssqlConnected,
  getMssqlPool: connection.getMssqlPool,
  ...articles,
  ...documents,
  ...org,
  ...users,
  ...portal
};
