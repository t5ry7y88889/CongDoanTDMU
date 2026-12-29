const { getValidGeminiKey, getValidGroqKey } = require('../../utils/noiDungBaoChi.util');
const { formatEditorialBriefForAgent } = require('./systemPrompts');
const { createResearchTools } = require('./researchTools');
const { createMediaTools } = require('./mediaTools');
const { createEditorTools } = require('./editorTools');
const { createPublishingTools } = require('./publishingTools');

/**
 * Khởi tạo danh mục Tools hỗ trợ biên tập tin bài tự hành cho Agent
 */
function createNewsroomTools(agentContext, onToolStatus, runtimeKeys = {}) {
  const {
    article = {},
    attachedFiles = [],
    eventPhotos = [],
    editorialBrief = null,
    selectedText = ''
  } = agentContext;

  const ctx = {
    article,
    attachedFiles,
    eventPhotos,
    editorialBrief,
    selectedText,
    briefSourceText: formatEditorialBriefForAgent(editorialBrief),
    resolvedGeminiKey: getValidGeminiKey(runtimeKeys.apiKey || agentContext.apiKey || ''),
    resolvedGroqKey: getValidGroqKey(runtimeKeys.groqApiKey || agentContext.groqApiKey || ''),
    resolvedCfAccountId: runtimeKeys.cloudflareAccountId || agentContext.cloudflareAccountId || '',
    resolvedCfApiToken: runtimeKeys.cloudflareApiToken || agentContext.cloudflareApiToken || '',
    resolvedFalKey: runtimeKeys.falApiKey || agentContext.falApiKey || '',
    resolvedUploadedBy: runtimeKeys.uploadedBy ?? agentContext.uploadedBy ?? null,
    latestUserMessage: String(runtimeKeys.latestUserMessage || agentContext.latestUserMessage || '').trim(),
    onToolStatus
  };

  return {
    ...createResearchTools(ctx),
    ...createMediaTools(ctx),
    ...createEditorTools(ctx),
    ...createPublishingTools(ctx)
  };
}

module.exports = { createNewsroomTools };
