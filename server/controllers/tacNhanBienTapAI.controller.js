const { parseMultipartDocumentUpload } = require('./editorial-ai/multipart');
const { uploadAndParseDocument } = require('./editorial-ai/upload.controller');
const {
  streamPackage,
  inlineEditSelection,
  handlePackageGenerator
} = require('./editorial-ai/package.controller');
const {
  extractFacts,
  generateEditorialPlan,
  matchMediaPhotos
} = require('./editorial-ai/factsAndPlan.controller');
const {
  checkGenreCompliance,
  auditPassage,
  auditFactCheck,
  captionPhotoWithVision
} = require('./editorial-ai/agentAndAudit.controller');
const {
  prepareEditorialBrief,
  searchStudioMedia,
  getStudioStyleExemplars
} = require('./editorial-ai/brief.controller');
const { generateFromFacts } = require('./editorial-ai/generate.controller');
const { autopilotGenerateArticle } = require('./editorial-ai/autopilot.controller');

module.exports = {
  parseMultipartDocumentUpload,
  uploadAndParseDocument,
  streamPackage,
  inlineEditSelection,
  handlePackageGenerator,
  extractFacts,
  generateEditorialPlan,
  matchMediaPhotos,
  checkGenreCompliance,
  prepareEditorialBrief,
  auditPassage,
  searchStudioMedia,
  getStudioStyleExemplars,
  generateFromFacts,
  auditFactCheck,
  captionPhotoWithVision,
  autopilotGenerateArticle
};
