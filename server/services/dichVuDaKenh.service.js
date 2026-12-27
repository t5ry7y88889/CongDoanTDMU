/**
 * Dịch vụ Điều Phối Đa Kênh & Lập Lịch Tự Động (Omnichannel Orchestrator)
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 *
 * Chức năng:
 *  - Xuất bản đồng thời Web + Facebook + Zalo
 *  - Hàng đợi bài viết hẹn giờ (Scheduled Queue)
 *  - Worker tự động quét bài đến hạn mỗi 30 giây
 */

const { publishToFacebook } = require('./dichVuFacebook.service');
const { publishToZaloOA } = require('./dichVuZalo.service');
const { getChannelCredentials } = require('./dichVuCauHinhKenh.service');
const { loadDB, saveDB } = require('../db');
const { isMssqlConnected } = require('../mssql_db');
const {
  createPublishJob,
  claimDuePublishJobs,
  completePublishJob,
  listPublishJobs,
  cancelPublishJob
} = require('./publishJobs.service');

function buildPublicArticleUrl(articleId) {
  const rawDomain = getChannelCredentials().web?.domain || process.env.PUBLIC_DOMAIN || 'http://localhost:3000';
  const siteUrl = String(rawDomain).trim().replace(/\/+$/, '') || 'http://localhost:3000';
  return `${siteUrl}/bai-viet?id=${articleId || ''}`;
}

/**
 * Phát hành đồng thời bài viết lên các kênh được chọn
 */
async function publishMultiChannel(params = {}) {
  let {
    channels = ['web'],
    articleId,
    title,
    sapo,
    content,
    fbCaption,
    fbPhotos,
    zaloText,
    zaloPhoto,
    facebookData,
    zaloData,
    webData,
    facebookAccountId,
    zaloAccountId,
    scheduledAt,
    skipJobLog = false
  } = params;

  if (webData) {
    if (!title && webData.title) title = webData.title;
    if (!sapo && webData.summary) sapo = webData.summary;
    if (!content && webData.content) content = webData.content;
    if (!zaloPhoto && webData.image) zaloPhoto = webData.image;
    if ((!fbPhotos || !fbPhotos.length) && webData.image) fbPhotos = [webData.image];
  }
  if (facebookData) {
    if (!fbCaption && facebookData.caption) fbCaption = facebookData.caption;
    if ((!fbPhotos || !fbPhotos.length) && facebookData.imageUrls) fbPhotos = facebookData.imageUrls;
    if ((!fbPhotos || !fbPhotos.length) && facebookData.imageUrl) fbPhotos = [facebookData.imageUrl];
  }
  if (zaloData) {
    if (!zaloText && zaloData.content) zaloText = zaloData.content;
    if (!zaloPhoto && zaloData.imageUrl) zaloPhoto = zaloData.imageUrl;
  }

  if (articleId && (!title || !fbCaption || !zaloText)) {
    try {
      const { getArticlesFromDb } = require('../mssql_db');
      const allArticles = await getArticlesFromDb({ status: 'all' });
      const found = allArticles.find(a => String(a.id) === String(articleId));
      if (found) {
        if (!title) title = found.title;
        if (!sapo) sapo = found.summary || found.sapo;
        if (!content) content = found.content;
        if (!fbCaption) fbCaption = found.noi_dung_fb || found.fbCaption || (found.title + '\n\n' + (found.summary || '') + '\n\n#CongDoanTDMU #TDMU');
        if (!zaloText) zaloText = found.noi_dung_zalo || found.zaloText || (found.title + '\n\n' + (found.summary || ''));
        if (!fbPhotos || !fbPhotos.length) {
          if (found.image) fbPhotos = [found.image];
        }
        if (!zaloPhoto) zaloPhoto = found.image;
      }
    } catch (e) {
      console.warn('[publishMultiChannel] Warning loading article:', e.message);
    }
  }
  // Nếu có hẹn giờ trong tương lai
  if (scheduledAt && new Date(scheduledAt) > new Date()) {
    const post = await createScheduledPost({
      channels,
      articleId,
      title,
      content,
      scheduledAt,
      fbData: { caption: fbCaption, photos: fbPhotos },
      zaloData: { text: zaloText, photo: zaloPhoto }
    });
    return {
      scheduled: true,
      message: `Đã lên lịch xuất bản lúc ${new Date(scheduledAt).toLocaleString('vi-VN')}`,
      scheduledPost: post
    };
  }

  const results = {};

  // Kênh 1: Website nội bộ (Cập nhật trực tiếp CSDL MSSQL & database.json sang 'published')
  if (channels.includes('web') || !channels.length) {
    if (articleId) {
      try {
        const { updateArticleInDb } = require('../mssql_db');
        await updateArticleInDb(articleId, {
          title,
          summary: sapo,
          content,
          status: 'published',
          publishedAt: new Date().toISOString()
        });
      } catch (err) {
        console.error('[publishMultiChannel] Lỗi cập nhật bài viết sang CSDL MSSQL:', err.message);
      }
    }
    results.web = {
      success: true,
      channel: 'web',
      articleId,
      articleUrl: buildPublicArticleUrl(articleId),
      publishedAt: new Date().toISOString()
    };
  }

  // Kênh 2: Facebook Fanpage
  if (channels.includes('facebook') || channels.includes('fb')) {
    try {
      const allPhotos = Array.isArray(fbPhotos) ? fbPhotos : (fbPhotos ? [fbPhotos] : []);
      results.facebook = await publishToFacebook({
        caption: fbCaption || sapo || title,
        articleTitle: title,
        articleId,
        imageUrls: allPhotos,
        imageUrl: allPhotos[0] || null,
        accountId: facebookAccountId
      });
      if (results.facebook && results.facebook.success && articleId) {
        try {
          const { updateArticleInDb } = require('../mssql_db');
          await updateArticleInDb(articleId, {
            fbPostId: results.facebook.postId || results.facebook.id,
            noi_dung_fb: fbCaption
          });
        } catch {}
      }
    } catch (err) {
      results.facebook = { success: false, channel: 'facebook', error: err.message };
    }
  }

  // Kênh 3: Zalo OA / Zalo Bot
  if (channels.includes('zalo')) {
    try {
      results.zalo = await publishToZaloOA({
        title,
        content: zaloText || sapo || title,
        articleId,
        imageUrl: zaloPhoto || (Array.isArray(fbPhotos) ? fbPhotos[0] : null),
        accountId: zaloAccountId
      });
      if (results.zalo && results.zalo.success && articleId) {
        try {
          const { updateArticleInDb } = require('../mssql_db');
          await updateArticleInDb(articleId, {
            zaloMsgId: results.zalo.messageId || results.zalo.msgId || results.zalo.message_id || null,
            noi_dung_zalo: zaloText
          });
        } catch {}
      }
    } catch (err) {
      results.zalo = { success: false, channel: 'zalo', error: err.message };
    }
  }

  // Ghi nhật ký phát hành thực tế vào dbo.PUBLISH_JOBS cho từng kênh (bỏ qua khi đang cập nhật lại job hẹn giờ có sẵn)
  if (!skipJobLog) {
    for (const [chKey, chRes] of Object.entries(results)) {
      createPublishJob({
        articleId,
        channelType: chKey,
        payload: { title, channels },
        status: chRes && chRes.success ? 'published' : 'failed',
        externalPostId: chRes?.postId || chRes?.id || chRes?.messageId || chRes?.msgId || chRes?.message_id || null,
        externalPostUrl: chRes?.articleUrl || chRes?.permalinkUrl || chRes?.postUrl || chRes?.targetUrl || null,
        errorMessage: chRes && !chRes.success ? (chRes.error || 'Publish failed') : null
      }).catch(() => {});
    }
  }

  return {
    success: Object.values(results).some(r => r.success),
    results,
    publishedAt: new Date().toISOString()
  };
}

/**
 * Tạo bài đăng hẹn giờ (lưu vào SQL dbo.PUBLISH_JOBS, fallback JSON nếu offline)
 */
async function createScheduledPost(data) {
  if (isMssqlConnected()) {
    const job = await createPublishJob({
      articleId: data.articleId || null,
      channelType: Array.isArray(data.channels) ? (data.channels[0] || 'web') : 'web',
      payload: data,
      scheduledAt: data.scheduledAt,
      status: 'pending'
    });
    if (!job) {
      throw new Error('Không thể tạo lịch phát hành trong dbo.PUBLISH_JOBS');
    }
    return {
      id: `job_${job.JobId}`,
      jobId: Number(job.JobId),
      ...data,
      status: 'pending',
      createdAt: job.CreatedAt
    };
  }

  const db = loadDB();
  if (!db.scheduledPosts) db.scheduledPosts = [];
  const newPost = {
    id: `sched_${Date.now()}`,
    ...data,
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  db.scheduledPosts.push(newPost);
  saveDB(db);
  return newPost;
}

/**
 * Lấy danh sách bài đăng hẹn giờ & nhật ký phát hành.
 * Khi MSSQL đang hoạt động, chỉ đọc từ dbo.PUBLISH_JOBS (không fallback sang JSON cũ).
 */
async function getScheduledPosts() {
  if (isMssqlConnected()) {
    return await listPublishJobs(50);
  }
  const db = loadDB();
  return db.scheduledPosts || [];
}

/**
 * Hủy một bài đăng hẹn giờ
 */
async function cancelScheduledPost(id) {
  if (isMssqlConnected() || String(id || '').startsWith('job_')) {
    return cancelPublishJob(id);
  }
  const db = loadDB();
  if (!db.scheduledPosts) return false;
  const idx = db.scheduledPosts.findIndex(p => p.id === id);
  if (idx !== -1) {
    db.scheduledPosts[idx].status = 'cancelled';
    saveDB(db);
    return true;
  }
  return false;
}

/**
 * Worker quét và thực thi các bài hẹn giờ đã đến hạn (dùng khóa nguyên tử SQL chống đăng lặp)
 */
async function executeScheduledPosts() {
  if (isMssqlConnected()) {
    try {
      const dueJobs = await claimDuePublishJobs(10);
      for (const job of dueJobs) {
        try {
          const payload = job.PayloadJson ? JSON.parse(job.PayloadJson) : {};
          const result = await publishMultiChannel({
            channels: payload.channels || [job.ChannelType],
            articleId: job.ArticleId || payload.articleId,
            title: payload.title,
            content: payload.content,
            fbCaption: payload.fbData?.caption,
            fbPhotos: payload.fbData?.photos,
            zaloText: payload.zaloData?.text,
            zaloPhoto: payload.zaloData?.photo,
            skipJobLog: true
          });
          const primaryRes =
            result.results?.[job.ChannelType] ||
            result.results?.facebook ||
            result.results?.zalo ||
            result.results?.web ||
            Object.values(result.results || {})[0] ||
            null;
          await completePublishJob(job.JobId, {
            status: result.success ? 'published' : 'failed',
            externalPostId: primaryRes?.postId || primaryRes?.id || primaryRes?.messageId || primaryRes?.msgId || primaryRes?.message_id || null,
            externalPostUrl: primaryRes?.articleUrl || primaryRes?.permalinkUrl || primaryRes?.postUrl || primaryRes?.targetUrl || null,
            errorMessage: result.success ? null : JSON.stringify(result.results).slice(0, 900)
          });
        } catch (err) {
          await completePublishJob(job.JobId, { status: 'failed', errorMessage: err.message });
        }
      }
    } catch (sqlErr) {
      console.warn('[Schedule Worker SQL]:', sqlErr.message);
    }
    return;
  }

  const db = loadDB();
  if (!db.scheduledPosts || db.scheduledPosts.length === 0) return;
  const now = new Date();
  for (const post of db.scheduledPosts) {
    if (post.status === 'pending' && new Date(post.scheduledAt) <= now) {
      try {
        post.status = 'processing';
        saveDB(db);
        const result = await publishMultiChannel({
          channels: post.channels,
          articleId: post.articleId,
          title: post.title,
          content: post.content,
          fbCaption: post.fbData?.caption,
          fbPhotos: post.fbData?.photos,
          zaloText: post.zaloData?.text,
          zaloPhoto: post.zaloData?.photo,
          skipJobLog: true
        });
        post.status = result.success ? 'published' : 'failed';
        post.result = result;
        post.executedAt = new Date().toISOString();
      } catch (err) {
        post.status = 'failed';
        post.error = err.message;
      }
      saveDB(db);
    }
  }
}

/**
 * Worker quét và thực thi các bài hẹn giờ đã đến hạn (quét mỗi 30 giây)
 */
function startScheduleWorker() {
  console.log('⏰ [Omnichannel Schedule Worker] Đã kích hoạt bộ lập lịch tự động (quét mỗi 30s)...');
  setInterval(async () => {
    try {
      await executeScheduledPosts();
    } catch (err) {
      console.error('[Schedule Worker Error]:', err.message);
    }
  }, 30000);
}

module.exports = {
  publishMultiChannel,
  createScheduledPost,
  getScheduledPosts,
  cancelScheduledPost,
  executeScheduledPosts,
  startScheduleWorker
};
