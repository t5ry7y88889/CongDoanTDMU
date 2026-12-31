/**
 * Article Controller - Quản lý Nghiệp Vụ Bài Báo & Bản Thảo
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 * Kiến trúc: MVC (Model - View - Controller)
 */

const { resolveThumbUrl } = require('../utils/thumbResolver.util');
const { writeAuditLog } = require('../services/auditLog.service');
const {
  getArticlesFromDb,
  getArticleByIdFromDb,
  insertArticleToDb,
  updateArticleInDb,
  deleteArticleFromDb,
  restoreArticleInDb,
  purgeArticleFromDb,
  incrementArticleReactionInDb
} = require('../mssql_db');

const STAFF_ROLES = new Set(['admin', 'editor', 'moderator', 'contributor', 'branch_leader']);
const RESTRICTED_AUTHOR_ROLES = new Set(['contributor', 'branch_leader']);
const ARTICLE_UPDATE_ALLOWLIST = [
  'title', 'summary', 'sapo', 'content', 'noi_dung', 'image', 'featuredImage',
  'categoryId', 'category', 'status', 'scheduledAt', 'noi_dung_fb', 'noi_dung_zalo',
  'reviewNotes', 'packageData', 'photos', 'author', 'isPinned'
];

function isStaffRequest(req) {
  return Boolean(req.user && STAFF_ROLES.has(String(req.user.role || '').toLowerCase()));
}

/**
 * Lấy danh sách bài viết (Hỗ trợ lọc theo chuyên mục, trạng thái, tìm kiếm và ?summaryOnly=1)
 */
async function getAllArticles(req, res) {
  try {
    const { category, status, search, summaryOnly, fields, page, limit } = req.query;
    const isSummaryMode = summaryOnly === '1' || summaryOnly === 'true' || fields === 'list';
    const parsedPage = page ? Math.max(1, parseInt(page, 10) || 1) : null;
    const parsedLimit = limit ? Math.min(100, Math.max(1, parseInt(limit, 10) || 12)) : null;
    const effectiveStatus = isStaffRequest(req) ? status : 'published';

    let list = await getArticlesFromDb(category, effectiveStatus, search, {
      summaryOnly: isSummaryMode,
      page: parsedPage,
      limit: parsedLimit
    });

    if (!parsedLimit) {
      if (effectiveStatus === 'trash') {
        list.sort((a, b) => {
          const delA = new Date(a.deletedAt || a.DeletedAt || 0).getTime();
          const delB = new Date(b.deletedAt || b.DeletedAt || 0).getTime();
          if (delB !== delA) return delB - delA;
          return (parseInt(b.id, 10) || 0) - (parseInt(a.id, 10) || 0);
        });
      } else {
        list.sort((a, b) => {
          const pinA = a.isPinned ? 1 : 0;
          const pinB = b.isPinned ? 1 : 0;
          if (pinB !== pinA) return pinB - pinA;
          const timeA = new Date(a.publishedAt || a.createdAt || 0).getTime();
          const timeB = new Date(b.publishedAt || b.createdAt || 0).getTime();
          if (timeB !== timeA) return timeB - timeA;
          return (parseInt(b.id, 10) || 0) - (parseInt(a.id, 10) || 0);
        });
      }
    }

    const enriched = list.map((item) => {
      const thumbImage = resolveThumbUrl(item.image);
      if (!isSummaryMode) {
        return thumbImage && thumbImage !== item.image ? { ...item, thumbImage } : item;
      }
      const { content: _c, packageData: _p, photos: _ph, ...rest } = item;
      return { ...rest, thumbImage };
    });

    res.json({
      success: true,
      count: enriched.length,
      ...(parsedLimit ? { page: parsedPage || 1, limit: parsedLimit } : {}),
      data: enriched
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Lấy danh sách bản thảo bài viết cho Drawer bên trái (bao gồm cả bài chờ duyệt, chờ sửa, đã duyệt)
 */
async function getDrafts(req, res) {
  try {
    const list = await getArticlesFromDb('all', 'drafts_drawer');
    list.sort((a, b) => (new Date(b.createdAt || b.updatedAt || 0)) - (new Date(a.createdAt || a.updatedAt || 0)));
    res.json({ success: true, count: list.length, data: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

function rewriteBodyImagesToThumbs(html) {
  if (!html || typeof html !== 'string') return html;
  return html.replace(/(<img\b[^>]*\bsrc=["'])([^"']+)(["'][^>]*>)/gi, (_m, pre, src, post) => {
    return `${pre}${resolveThumbUrl(src)}${post}`;
  });
}

/**
 * Lấy chi tiết một bài viết theo ID
 */
async function getArticleById(req, res) {
  try {
    const articleId = parseInt(req.params.id, 10);
    if (!articleId || Number.isNaN(articleId)) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết' });
    }

    const item = await getArticleByIdFromDb(articleId);
    if (!item || (item.status !== 'published' && !isStaffRequest(req))) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết' });
    }

    try {
      await incrementArticleReactionInDb(articleId, 'view');
    } catch { /* ignore view counter error */ }

    const optimized = {
      ...item,
      thumbImage: resolveThumbUrl(item.image),
      content: rewriteBodyImagesToThumbs(item.content),
      content_web: rewriteBodyImagesToThumbs(item.content_web),
      noi_dung_web: rewriteBodyImagesToThumbs(item.noi_dung_web)
    };
    res.json({ success: true, data: optimized });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Tạo mới một bài viết hoặc lưu bản thảo
 */
async function createArticle(req, res) {
  try {
    const rawData = req.body || {};
    const isDraft = rawData.isDraft || rawData.status === 'draft';
    const cleanTitle = (rawData.title || (isDraft ? 'Bản thảo chưa đặt tên' : 'Tin tức Công đoàn')).trim();

    let catId = parseInt(rawData.categoryId, 10);
    if (!Number.isInteger(catId) || catId < 1) {
      const catStr = String(rawData.category || '').toLowerCase();
      if (catStr.includes('chăm lo') || catStr.includes('phúc lợi') || catStr.includes('cham-lo')) catId = 2;
      else if (catStr.includes('thi đua') || catStr.includes('tuyên giáo') || catStr.includes('thi-dua')) catId = 3;
      else catId = 1;
    }

    const userRole = String(req.user?.role || '').toLowerCase();
    let targetStatus = isDraft ? 'draft' : (rawData.status || 'published');
    if (RESTRICTED_AUTHOR_ROLES.has(userRole) && !['draft', 'pending_review'].includes(targetStatus)) {
      targetStatus = 'pending_review';
    }
    const publishedAt = targetStatus === 'published' ? (rawData.publishedAt || new Date().toISOString()) : null;

    const newArticle = {
      title: cleanTitle.slice(0, 250),
      summary: (rawData.summary || rawData.sapo || cleanTitle).trim(),
      content: rawData.content || rawData.noi_dung || cleanTitle,
      image: rawData.image || rawData.featuredImage || '/uploads/thumbs/art_3_cover.jpg',
      categoryId: catId,
      authorId: parseInt(req.user?.id, 10) || 1,
      author: rawData.author || req.user?.ho_ten || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một',
      status: targetStatus,
      isAiGenerated: Boolean(rawData.isAiGenerated),
      aiPrompt: rawData.aiPrompt || null,
      noi_dung_fb: rawData.noi_dung_fb || rawData.noiDungFb || rawData.fbCaption || null,
      noi_dung_zalo: rawData.noi_dung_zalo || rawData.noiDungZalo || rawData.zaloText || null,
      reviewNotes: rawData.reviewNotes || rawData.ghi_chu_kiem_duyet || null,
      publishedAt
    };

    const saved = await insertArticleToDb(newArticle);
    res.status(201).json({ success: true, data: saved });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Cập nhật nội dung bài viết
 */
async function updateArticle(req, res) {
  try {
    const body = req.body || {};
    const filteredData = {};
    for (const key of ARTICLE_UPDATE_ALLOWLIST) {
      if (Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined) {
        filteredData[key] = body[key];
      }
    }

    if (Object.prototype.hasOwnProperty.call(filteredData, 'isPinned')) {
      const rawPin = filteredData.isPinned;
      filteredData.isPinned = rawPin === true || rawPin === 1 || rawPin === '1' || rawPin === 'true';
    }

    const userRole = String(req.user?.role || '').toLowerCase();
    const nextStatus = filteredData.status !== undefined ? String(filteredData.status).trim().toLowerCase() : undefined;
    if (nextStatus !== undefined) {
      filteredData.status = nextStatus;
    }
    if (RESTRICTED_AUTHOR_ROLES.has(userRole) && nextStatus !== undefined && !['draft', 'pending_review'].includes(nextStatus)) {
      return res.status(403).json({
        success: false,
        error: 'Cộng tác viên chỉ được lưu nháp hoặc gửi duyệt, không có quyền tự xuất bản hoặc hẹn lịch.'
      });
    }

    filteredData.reviewerId = req.user?.id || null;
    const updated = await updateArticleInDb(req.params.id, filteredData);
    if (!updated) return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết để cập nhật' });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Thẩm định, duyệt bài hoặc trả bài yêu cầu sửa (Dành cho Ban Biên Tập / Admin)
 */
async function reviewArticle(req, res) {
  try {
    const { id } = req.params;
    const { action, reviewNotes } = req.body || {};
    const cleanNotes = String(reviewNotes || '').trim();

    let targetStatus = 'approved';
    if (action === 'request_revision' || action === 'reject') {
      if (!cleanNotes) {
        return res.status(400).json({
          success: false,
          code: 'REVISION_REASON_REQUIRED',
          error: 'Bắt buộc nhập lý do / nhận xét yêu cầu chỉnh sửa trước khi trả bài về tác giả.'
        });
      }
      targetStatus = 'requires_revision';
    } else if (action === 'publish') {
      targetStatus = 'published';
    } else if (action === 'approved' || action === 'approve') {
      targetStatus = 'approved';
    } else if (action) {
      return res.status(400).json({ success: false, error: `Hành động thẩm định không hợp lệ: ${action}` });
    }

    const before = await getArticleByIdFromDb(id).catch(() => null);
    const finalNotes = cleanNotes || (targetStatus === 'approved' ? 'Bài viết đã được Ban Biên tập phê duyệt' : 'Bài viết đã được phê duyệt và xuất bản');

    const updated = await updateArticleInDb(id, {
      status: targetStatus,
      reviewNotes: finalNotes,
      reviewerId: req.user?.id || null
    });

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết để thẩm định' });
    }

    await writeAuditLog({
      entityType: 'article',
      entityId: id,
      action: targetStatus === 'approved' ? 'review_approved' : (targetStatus === 'requires_revision' ? 'review_revision_requested' : 'review_published'),
      actorUser: req.user || null,
      beforeData: { status: before?.status || null, title: before?.title || null },
      afterData: { status: targetStatus, reviewNotes: finalNotes, title: updated.title || before?.title || null }
    });

    res.json({
      success: true,
      message: targetStatus === 'approved' ? 'Đã duyệt bài viết thành công' : (targetStatus === 'requires_revision' ? 'Đã trả bài và gửi yêu cầu chỉnh sửa đến cán bộ' : 'Đã xuất bản bài viết thành công'),
      status: targetStatus,
      reviewNotes: finalNotes
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Khôi phục bài viết từ thùng rác
 */
async function restoreArticle(req, res) {
  try {
    const targetStatus = req.body?.status || 'draft';
    const ok = await restoreArticleInDb(req.params.id, targetStatus);
    if (!ok) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết trong thùng rác để khôi phục' });
    }
    res.json({ success: true, message: 'Đã khôi phục bài viết thành công', status: targetStatus });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Xóa mềm bài viết (chuyển vào thùng rác) hoặc xóa vĩnh viễn (?permanent=1, chỉ Admin)
 */
async function deleteArticle(req, res) {
  try {
    const isPermanent = req.query.permanent === '1' || req.query.permanent === 'true';
    if (isPermanent) {
      const userRole = String(req.user?.role || '').toLowerCase();
      if (userRole !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Chỉ Quản trị viên (Admin) mới có quyền xóa vĩnh viễn bài viết.'
        });
      }
      const purged = await purgeArticleFromDb(req.params.id);
      if (!purged) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết trong thùng rác để xóa vĩnh viễn' });
      }
      return res.json({ success: true, purged: true, message: 'Đã xóa vĩnh viễn bài viết thành công' });
    }

    const ok = await deleteArticleFromDb(req.params.id);
    if (!ok) return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết để xóa' });
    res.json({ success: true, message: 'Đã xóa bài viết thành công' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Thả cảm xúc / Tương tác bài viết
 */
async function reactArticle(req, res) {
  try {
    const { id } = req.params;
    const { type, reaction_type } = req.body || {};
    const reactType = reaction_type || type || 'like';
    await incrementArticleReactionInDb(id, reactType);

    const target = await getArticleByIdFromDb(id);

    res.json({
      success: true,
      action: 'added',
      reaction_type: reactType,
      likesCount: target ? (target.likesCount || 0) : 0,
      clapsCount: target ? (target.clapsCount || 0) : 0
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

module.exports = {
  getAllArticles,
  getDrafts,
  getArticleById,
  createArticle,
  updateArticle,
  restoreArticle,
  deleteArticle,
  reactArticle,
  reviewArticle
};
