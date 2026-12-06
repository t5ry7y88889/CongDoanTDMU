/**
 * AI & Newsroom Agent Routes - Định Tuyến Trí Tuệ Nhân Tạo & Tác Nhân Biên Tập
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 */

const express = require('express');
const router = express.Router();

const aiCtrl = require('../controllers/triTueNhanTao.controller');
const docExportCtrl = require('../controllers/taiLieuXuatBanAI.controller');
const editorialCtrl = require('../controllers/tacNhanBienTapAI.controller');

// Trạng thái API Key & Động cơ AI cục bộ
router.get('/key-status', aiCtrl.getKeyStatus);
router.get('/local-engine-status', aiCtrl.getLocalEngineStatus);

// Đọc hiểu tài liệu đa định dạng & Xuất bản Word / PDF
router.post('/upload-and-parse', docExportCtrl.uploadAndParseDocument);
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
