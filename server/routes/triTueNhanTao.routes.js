/**
 * AI & Newsroom Agent Routes - Định Tuyến Trí Tuệ Nhân Tạo & Tác Nhân Biên Tập
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 */

const express = require('express');
const router = express.Router();

const aiCtrl = require('../controllers/triTueNhanTao.controller');
const docExportCtrl = require('../controllers/taiLieuXuatBanAI.controller');
const editorialCtrl = require('../controllers/tacNhanBienTapAI.controller');
const { requireStaff, requireRole } = require('../middleware/auth.middleware');
const {
  getKnowledgeBaseStatus,
  syncKnowledgeBaseFromDb,
  searchKnowledgeBase,
  lookupOfficialEntities
} = require('../services/knowledgeBase.service');
const {
  aiTelemetryMiddleware,
  getAiTelemetrySummary,
  getRecentAiRuns
} = require('../services/aiTelemetry.service');

// Toàn bộ phân hệ AI Studio & Biên tập yêu cầu đăng nhập quyền Cán bộ / Biên tập viên
router.use(requireStaff);
// Tự động ghi nhật ký theo dõi (dbo.AI_RUNS) cho mọi tác vụ AI
router.use(aiTelemetryMiddleware);

// Thống kê & Nhật ký sử dụng AI thực tế (dbo.AI_RUNS)
router.get('/telemetry', async (req, res) => {
  try {
    const summary = await getAiTelemetrySummary(req.query.days || 30);
    res.json({ success: true, data: summary });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/runs', async (req, res) => {
  try {
    const runs = await getRecentAiRuns(req.query.limit || 30);
    res.json({ success: true, count: runs.length, data: runs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Kho Tri Thức AI (Hybrid RAG: MSSQL dbo.KNOWLEDGE_CHUNKS + Structured Lookup)
router.get('/knowledge/status', async (_req, res) => {
  try {
    const status = await getKnowledgeBaseStatus();
    res.json({ success: true, data: status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/knowledge/reindex', requireRole('admin', 'editor'), async (req, res) => {
  try {
    const { withEmbeddings = true, apiKey = '' } = req.body || {};
    const stats = await syncKnowledgeBaseFromDb({
      apiKey,
      withEmbeddings: Boolean(withEmbeddings)
    });
    res.json({ success: true, data: stats });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/knowledge/search', async (req, res) => {
  try {
    const { query = '', topK = 6, sourceTypes = null, includeInactive = false, apiKey = '' } = req.body || {};
    const [rag, entities] = await Promise.all([
      searchKnowledgeBase(query, { topK, sourceTypes, includeInactive, apiKey }),
      lookupOfficialEntities(query, 'all')
    ]);
    res.json({ success: true, data: { ...rag, structuredEntities: entities } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Trạng thái API Key Cloud AI (Google Gemini & Groq)
router.get('/key-status', aiCtrl.getKeyStatus);

// Đọc hiểu tài liệu đa định dạng (hỗ trợ multipart/form-data tới 60MB & Base64 JSON) & Xuất bản Word / PDF
router.post('/upload-and-parse', editorialCtrl.parseMultipartDocumentUpload, editorialCtrl.uploadAndParseDocument);
router.post('/export/word', docExportCtrl.exportArticleToWord);
router.post('/export/pdf', docExportCtrl.exportArticleToPdf);

// Tác vụ AI sinh bài, kế hoạch, kiểm tra chất lượng & Copilot
router.post('/generate', aiCtrl.generateArticle);
router.post('/event-plan-generator', aiCtrl.generateEventPlan);
router.post('/image-prompt-generator', aiCtrl.generateImagePrompt);
router.post('/quality-check', aiCtrl.checkArticleQuality);
router.post('/chat', aiCtrl.chatCopilot);
router.post('/chat-stream', aiCtrl.chatCopilotStream);
router.post('/floating-command', aiCtrl.runFloatingCommand);
router.post('/repurpose', aiCtrl.repurposeContent);
router.post('/generate-image', aiCtrl.generateImage);
router.post('/agent-chat', aiCtrl.runAgentChat);

// Quy trình biên tập chuẩn hóa đa tầng, Vision & Auto-Pilot
router.post('/prepare-editorial-brief', editorialCtrl.prepareEditorialBrief);
router.post('/passage-audit', editorialCtrl.auditPassage);
router.get('/media-search', editorialCtrl.searchStudioMedia);
router.get('/style-exemplars', editorialCtrl.getStudioStyleExemplars);
router.post('/package-stream', editorialCtrl.streamPackage);
router.post('/inline-edit', editorialCtrl.inlineEditSelection);
router.post('/extract-facts', editorialCtrl.extractFacts);
router.post('/editorial-plan', editorialCtrl.generateEditorialPlan);
router.post('/media-match', editorialCtrl.matchMediaPhotos);
router.post('/compliance-check', editorialCtrl.checkGenreCompliance);
router.post('/generate-from-facts', editorialCtrl.generateFromFacts);
router.post('/fact-check-audit', editorialCtrl.auditFactCheck);
router.post('/package-generator', editorialCtrl.handlePackageGenerator);
router.post('/studio-package', editorialCtrl.handlePackageGenerator);
router.post('/vision-caption', editorialCtrl.captionPhotoWithVision);
router.post('/autopilot-generate', editorialCtrl.autopilotGenerateArticle);

module.exports = router;
