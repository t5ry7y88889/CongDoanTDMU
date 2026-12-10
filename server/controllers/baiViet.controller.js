/**
 * Article Controller - Quản lý Nghiệp Vụ Bài Báo & Bản Thảo
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 * Kiến trúc: MVC (Model - View - Controller)
 */

const { resolveThumbUrl } = require('../utils/thumbResolver.util');
const {
  getArticlesFromDb,
  insertArticleToDb,
  updateArticleInDb,
  deleteArticleFromDb,
  incrementArticleReactionInDb
} = require('../mssql_db');

/**
 * Lấy danh sách bài viết (Hỗ trợ lọc theo chuyên mục, trạng thái, tìm kiếm và ?summaryOnly=1)
 */
async function getAllArticles(req, res) {
  try {
    const { category, status, search, summaryOnly, fields, page, limit } = req.query;
    const isSummaryMode = summaryOnly === '1' || summaryOnly === 'true' || fields === 'list';
    const parsedPage = page ? Math.max(1, parseInt(page, 10) || 1) : null;
    const parsedLimit = limit ? Math.min(100, Math.max(1, parseInt(limit, 10) || 12)) : null;

    let list = await getArticlesFromDb(category, status, search, {
      summaryOnly: isSummaryMode,
      page: parsedPage,
      limit: parsedLimit
    });

    if (!parsedLimit) {
      list.sort((a, b) => {
        const timeA = new Date(a.publishedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.publishedAt || b.createdAt || 0).getTime();
        if (timeB !== timeA) return timeB - timeA;
        return (parseInt(b.id) || 0) - (parseInt(a.id) || 0);
      });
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
    const articleId = parseInt(req.params.id);
    try {
      await incrementArticleReactionInDb(articleId, 'view');
    } catch { /* ignore view counter error */ }

    const list = await getArticlesFromDb('all', 'all');
    const item = list.find(a => String(a.id) === String(articleId));
    if (!item) return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết' });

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
    const rawData = req.body;
    const isDraft = rawData.isDraft || rawData.status === 'draft';
    const cleanTitle = (rawData.title || (isDraft ? 'Bản thảo chưa đặt tên' : 'Tin tức Công đoàn')).trim();

    // Xử lý categoryId hợp lệ (1: Hoạt động & Phong trào, 2: Chăm lo & Phúc lợi, 3: Thi đua & Tuyên giáo)
    let catId = parseInt(rawData.categoryId);
    if (!catId || isNaN(catId) || catId < 1 || catId > 3) {
      const catStr = String(rawData.category || '').toLowerCase();
      if (catStr.includes('chăm lo') || catStr.includes('phúc lợi') || catStr.includes('cham-lo')) catId = 2;
      else if (catStr.includes('thi đua') || catStr.includes('tuyên giáo') || catStr.includes('thi-dua')) catId = 3;
      else catId = 1;
    }

    const newArticle = {
      title: cleanTitle.slice(0, 250),
      summary: (rawData.summary || rawData.sapo || cleanTitle).trim(),
      content: rawData.content || rawData.noi_dung || cleanTitle,
      image: rawData.image || rawData.featuredImage || 'images/banner.jpg',
      categoryId: catId,
      authorId: parseInt(rawData.authorId) || 1,
      author: rawData.author || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một',
      status: isDraft ? 'draft' : (rawData.status || 'published'),
      isAiGenerated: Boolean(rawData.isAiGenerated),
      aiPrompt: rawData.aiPrompt || null,
      noi_dung_fb: rawData.noi_dung_fb || rawData.noiDungFb || rawData.fbCaption || null,
      noi_dung_zalo: rawData.noi_dung_zalo || rawData.noiDungZalo || rawData.zaloText || null,
      reviewNotes: rawData.reviewNotes || rawData.ghi_chu_kiem_duyet || null,
      publishedAt: isDraft ? null : (rawData.publishedAt || new Date().toISOString())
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
    const updated = await updateArticleInDb(req.params.id, req.body);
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
    const { action, reviewNotes, reviewerName: _reviewerName, reviewerId } = req.body;
    let targetStatus = 'approved';
    if (action === 'request_revision' || action === 'reject') {
      targetStatus = 'requires_revision';
    } else if (action === 'publish') {
      targetStatus = 'published';
    } else if (action === 'approved' || action === 'approve') {
      targetStatus = 'approved';
    }

    const updated = await updateArticleInDb(id, {
      status: targetStatus,
      reviewNotes: reviewNotes || (targetStatus === 'approved' ? 'Bài viết đã được duyệt phê duyệt' : 'Yêu cầu chỉnh sửa bài viết'),
      authorId: reviewerId || 1
    });

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết để thẩm định' });
    }

    res.json({
      success: true,
      message: targetStatus === 'approved' ? 'Đã duyệt bài viết thành công' : (targetStatus === 'requires_revision' ? 'Đã trả bài và gửi yêu cầu chỉnh sửa đến cán bộ' : 'Đã xuất bản bài viết thành công'),
      status: targetStatus,
      reviewNotes
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Xóa một bài viết
 */
async function deleteArticle(req, res) {
  try {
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
    const { type, reaction_type } = req.body;
    const reactType = reaction_type || type || 'like';
    await incrementArticleReactionInDb(id, reactType);

    const list = await getArticlesFromDb('all', 'all');
    const target = list.find(a => String(a.id) === String(id));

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
  deleteArticle,
  reactArticle,
  reviewArticle
};
