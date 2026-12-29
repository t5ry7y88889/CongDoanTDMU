/**
 * ============================================================================
 * 3-WAY FACT VERIFICATION, ANTI-FABRICATION & CONTRADICTION ENGINE (facade)
 *
 * The implementation lives in ./fact-check/:
 *   textMatchers       - person/degree/role patterns, exact date/number & strict clause matchers
 *   deterministicRules - ground-truth rules for leaders, CDBP/TCD units, address/phone, docs & numbers
 *   dedupAndScoring    - rubric mapping, semantic-anchor deduplication, trustScore & verdict
 *   auditor            - verifyArticleFacts, optional Hybrid-RAG LLM audit & auditPassageFactCheck
 * ============================================================================
 */

const { verifyArticleFacts, auditPassageFactCheck } = require('./fact-check/auditor');
const { dateMatchesSource, extractStrictLeaderClause } = require('./fact-check/deterministicRules');
const { mapStatusToRubric, mapRubricToLegacyStatus } = require('./fact-check/dedupAndScoring');

module.exports = {
  verifyArticleFacts,
  auditPassageFactCheck,
  dateMatchesSource,
  extractStrictLeaderClause,
  mapStatusToRubric,
  mapRubricToLegacyStatus
};
