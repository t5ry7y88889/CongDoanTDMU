const { createNewsroomTools } = require('./newsroom-agent/tools');
const { executeNewsroomAgent } = require('./newsroom-agent/runner');

module.exports = {
  createNewsroomTools,
  executeNewsroomAgent
};
