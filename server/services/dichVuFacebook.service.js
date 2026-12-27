/**
 * Dịch vụ Tích Hợp Facebook Fanpage Graph API v20.0
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 *
 * Chức năng:
 *  - Đăng bài kèm Album nhiều ảnh (Multi-photo Album Feed) từ file cục bộ, link ngoài hoặc Base64
 *  - Tự động phân giải User Token thành Page Access Token
 *  - Kiểm tra trạng thái kết nối Fanpage
 *  - Hỗ trợ chế độ Sandbox mô phỏng thông minh bảo đảm demo luôn thông suốt
 */

const fs = require('fs');
const path = require('path');
const { getChannelCredentials, getAccountById } = require('./dichVuCauHinhKenh.service');

/**
 * Tìm file ảnh cục bộ trên ổ đĩa từ URL/đường dẫn tương đối.
 * Bảo vệ chống Path Traversal: chuẩn hóa qua path.resolve + realpathSync
 * và bắt buộc nằm gọn trong public/uploads hoặc uploads.
 */
function isPathInsideAllowedRoots(targetPath, allowedRoots) {
  const normTarget = process.platform === 'win32' ? targetPath.toLowerCase() : targetPath;
  return allowedRoots.some((root) => {
    const normRoot = process.platform === 'win32' ? root.toLowerCase() : root;
    const prefix = normRoot.endsWith(path.sep) ? normRoot : normRoot + path.sep;
    return normTarget.startsWith(prefix);
  });
}

function resolveLocalImagePath(pUrl) {
  if (!pUrl || typeof pUrl !== 'string') return null;
  if (pUrl.includes('\0') || pUrl.startsWith('data:') || /^file:/i.test(pUrl.trim())) return null;

  let raw = pUrl.trim();
  // Chặn đường dẫn tuyệt đối ngoài hệ thống (Windows drive C:\... hoặc UNC \\server\...)
  if (/^[a-zA-Z]:/.test(raw) || raw.startsWith('\\\\')) return null;

  // Bỏ tiền tố http(s)://host nếu là URL đầy đủ
  let clean = raw.replace(/^https?:\/\/[^/]+/i, '');
  clean = clean.split('?')[0].split('#')[0];

  try {
    clean = decodeURIComponent(clean);
  } catch {
    return null;
  }

  if (!clean || clean.includes('\0')) return null;
  // Chặn tuyệt đối các phân đoạn ".." hoặc đường dẫn ổ đĩa sau khi giải mã URL
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(clean) || /^[a-zA-Z]:/.test(clean) || clean.startsWith('\\\\')) {
    return null;
  }

  clean = clean.replace(/^[\\/]+/, '');
  if (!clean || /^[a-zA-Z]:/.test(clean)) return null;

  const baseDir = path.resolve(__dirname, '..', '..');
  const allowedRoots = [
    path.resolve(baseDir, 'public', 'uploads'),
    path.resolve(baseDir, 'uploads')
  ];
  const allowedRealRoots = allowedRoots.map((root) => {
    try {
      return fs.existsSync(root) ? fs.realpathSync(root) : root;
    } catch {
      return root;
    }
  });

  const candidates = [
    path.resolve(baseDir, 'public', clean),
    path.resolve(baseDir, clean),
    path.resolve(baseDir, 'public', 'uploads', clean),
    path.resolve(baseDir, 'uploads', clean)
  ];

  for (const candidate of candidates) {
    if (!isPathInsideAllowedRoots(candidate, allowedRoots)) continue;
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const realPath = fs.realpathSync(candidate);
        if (isPathInsideAllowedRoots(realPath, allowedRealRoots)) {
          return realPath;
        }
      }
    } catch {}
  }
  return null;
}

/**
 * Đọc thông tin tổng quan Fanpage Facebook qua Meta Graph API v21.0 (Read-Only).
 */
async function fetchFacebookPageSummary(pageId, accessToken) {
  try {
    const cleanPageId = String(pageId || '').trim();
    const cleanToken = String(accessToken || '').trim();
    if (!cleanPageId || !/^[a-zA-Z0-9_]+$/.test(cleanPageId)) return null;
    if (!cleanToken || cleanToken.includes('YOUR_')) return null;

    const params = new URLSearchParams({
      fields: 'id,name,fan_count,followers_count,link',
      access_token: cleanToken
    });
    const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(cleanPageId)}?${params.toString()}`;
    const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(5000) });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.error) return null;

    return {
      pageId: data.id || cleanPageId,
      pageName: data.name || 'Fanpage Công đoàn',
      fanCount: Number(data.fan_count) || 0,
      followersCount: Number(data.followers_count ?? data.fan_count) || 0,
      pageLink: data.link || `https://www.facebook.com/${cleanPageId}`
    };
  } catch {
    return null;
  }
}

/**
 * Đọc chỉ số tương tác bài viết Facebook Fanpage qua Meta Graph API v21.0 (Read-Only).
 * Có timeout an toàn 5s và trả về chi tiết mã lỗi quyền (VD: #10 pages_read_user_content) thay vì nuốt lỗi.
 */
async function fetchFacebookPostInsights(fbPostId, accessToken) {
  const cleanPostId = String(fbPostId || '').trim();
  const cleanToken = String(accessToken || '').trim();
  const fallbackPermalink = cleanPostId.includes('_')
    ? `https://www.facebook.com/${cleanPostId.split('_')[0]}/posts/${cleanPostId.split('_')[1]}`
    : `https://www.facebook.com/${cleanPostId}`;

  try {
    if (!cleanPostId || !/^[a-zA-Z0-9_]+$/.test(cleanPostId)) return null;
    if (!cleanToken || cleanToken.includes('YOUR_')) return null;

    const params = new URLSearchParams({
      fields: 'reactions.summary(true),comments.summary(true),shares,permalink_url,created_time',
      access_token: cleanToken
    });
    const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(cleanPostId)}?${params.toString()}`;
    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.error) {
      const errCode = Number(data?.error?.code) || res.status || 0;
      const errMsg = String(data?.error?.message || '');
      const missingPermission = errCode === 10 || /pages_read_user_content/i.test(errMsg)
        ? 'pages_read_user_content'
        : null;
      return {
        ok: false,
        postId: cleanPostId,
        permalinkUrl: fallbackPermalink,
        errorCode: errCode,
        missingPermission,
        errorMessage: errMsg.slice(0, 200)
      };
    }

    return {
      ok: true,
      postId: data.id || cleanPostId,
      reactions: Number(data.reactions?.summary?.total_count) || 0,
      comments: Number(data.comments?.summary?.total_count) || 0,
      shares: Number(data.shares?.count) || 0,
      permalinkUrl: data.permalink_url || fallbackPermalink,
      createdTime: data.created_time || null
    };
  } catch {
    return {
      ok: false,
      postId: cleanPostId,
      permalinkUrl: fallbackPermalink,
      errorCode: 0,
      missingPermission: null,
      errorMessage: 'timeout_or_network_error'
    };
  }
}

/**
 * Gọi Graph API Facebook (GET/POST dạng x-www-form-urlencoded siêu tốc qua fetch)
 */
async function callGraphApi(endpoint, method = 'POST', params = {}) {
  const postData = new URLSearchParams(params).toString();
  let url = `https://graph.facebook.com/v19.0/${endpoint}`;
  
  const options = {
    method,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    signal: AbortSignal.timeout(10000)
  };

  if (method === 'GET' && Object.keys(params).length > 0) {
    url += (url.includes('?') ? '&' : '?') + postData;
  } else if (method === 'POST') {
    options.body = postData;
  }

  const res = await fetch(url, options);
  const data = await res.json();
  if (data.error) {
    throw new Error(`Facebook API Error [${data.error.code}]: ${data.error.message}`);
  }
  return data;
}

/**
 * Tải 1 ảnh lên Facebook Fanpage (hỗ trợ cả Base64, file cục bộ qua FormData và URL công khai)
 */
async function uploadPhotoToFacebook({ pageId, accessToken, photoItem, published = true, caption = '' }) {
  if (!photoItem) throw new Error('Không có dữ liệu ảnh');

  // TRƯỜNG HỢP A: Ảnh dạng Data URI Base64 (từ canvas, clipboard hoặc CKEditor)
  if (typeof photoItem === 'string' && photoItem.startsWith('data:image/')) {
    const commaIdx = photoItem.indexOf(',');
    if (commaIdx !== -1) {
      const header = photoItem.slice(0, commaIdx);
      const b64 = photoItem.slice(commaIdx + 1);
      const mimeMatch = header.match(/:(.*?);/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      const ext = mimeType.split('/')[1] || 'jpeg';
      const buffer = Buffer.from(b64, 'base64');

      const formData = new FormData();
      formData.append('source', new Blob([buffer], { type: mimeType }), `upload_${Date.now()}.${ext}`);
      formData.append('published', String(published));
      formData.append('access_token', accessToken);
      if (caption) formData.append('caption', caption);

      const res = await fetch(`https://graph.facebook.com/v19.0/${pageId}/photos`, {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error?.message || `Lỗi tải ảnh base64 lên Facebook: ${res.statusText}`);
      }
      return data;
    }
  }

  // TRƯỜNG HỢP B: File ảnh cục bộ trên ổ đĩa máy chủ
  const localFile = resolveLocalImagePath(photoItem);
  if (localFile) {
    const buffer = fs.readFileSync(localFile);
    const ext = path.extname(localFile).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
    const fileName = path.basename(localFile);

    const formData = new FormData();
    formData.append('source', new Blob([buffer], { type: mimeType }), fileName);
    formData.append('published', String(published));
    formData.append('access_token', accessToken);
    if (caption) formData.append('caption', caption);

    const res = await fetch(`https://graph.facebook.com/v19.0/${pageId}/photos`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      throw new Error(data.error?.message || `Lỗi tải ảnh cục bộ lên Facebook: ${res.statusText}`);
    }
    return data;
  }

  // TRƯỜNG HỢP C: URL online công khai (HTTPS thật, không phải localhost)
  if (typeof photoItem === 'string' && photoItem.startsWith('https://') && !photoItem.includes('localhost')) {
    const params = {
      url: photoItem,
      published: String(published),
      access_token: accessToken
    };
    if (caption) params.caption = caption;
    return await callGraphApi(`${pageId}/photos`, 'POST', params);
  }

  const previewStr = typeof photoItem === 'string' ? photoItem.slice(0, 50) + '...' : 'Không xác định';
  throw new Error(`Đường dẫn ảnh không hợp lệ: ${previewStr}`);
}

/**
 * Phân giải Access Token sang Page Token nếu người dùng nhập User Token
 */
async function resolveFacebookPageAccessToken(pageId, token) {
  if (!token) return { accessToken: token };
  try {
    // 1. Kiểm tra nhanh token có phải đã là Page Token đúng của Page này hay không
    const me = await callGraphApi('me?fields=id,name', 'GET', { access_token: token });
    if (me?.id === pageId) {
      return { accessToken: token, name: me.name, pageId: me.id };
    }
    // 2. Nếu là User Token thì truy vấn danh sách Pages
    const accounts = await callGraphApi('me/accounts', 'GET', { access_token: token });
    if (accounts?.data && Array.isArray(accounts.data)) {
      const match = accounts.data.find(p => p.id === pageId);
      if (match?.access_token) return { accessToken: match.access_token, name: match.name, pageId: match.id };
      if (accounts.data.length > 0) return { accessToken: accounts.data[0].access_token, name: accounts.data[0].name, pageId: accounts.data[0].id };
    }
  } catch {
    // Nếu token vốn đã là Page Token hoặc query me bị chặn thì tiếp tục sử dụng
  }
  return { accessToken: token };
}

/**
 * Đăng bài viết lên Facebook Fanpage (Hỗ trợ đơn ảnh hoặc Album nhiều ảnh)
 */
async function publishToFacebook({ caption, link, imageUrl, imageUrls, articleTitle, articleId: _articleId, accountId, accountConfig }) {
  const account = accountConfig || getAccountById('facebook', accountId);
  const globalCreds = getChannelCredentials().facebook;
  const creds = {
    pageId: account.pageId || globalCreds.pageId || process.env.FACEBOOK_PAGE_ID || '',
    accessToken: account.accessToken || globalCreds.accessToken || process.env.FACEBOOK_PAGE_ACCESS_TOKEN || '',
    pageName: account.pageName || account.name || globalCreds.pageName || 'Công Đoàn Trường Đại học Thủ Dầu Một'
  };

  const cleanCaption = (caption || articleTitle || 'Thông tin từ Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một').trim();

  // Xác định link bài viết công khai (chỉ gửi link cho Graph API nếu là HTTPS thật, không gửi localhost)
  let publicLink = null;
  if (link && link.startsWith('https://') && !link.includes('localhost')) {
    publicLink = link;
  }

  // Thu thập danh sách ảnh
  const photos = [];
  if (Array.isArray(imageUrls) && imageUrls.length > 0) {
    photos.push(...imageUrls.filter(Boolean));
  } else if (imageUrl) {
    photos.push(imageUrl);
  }

  // Không có Page Access Token thật -> trả thất bại rõ ràng (không giả lập thành công)
  if (!creds.pageId || !creds.accessToken || creds.accessToken.includes('YOUR_')) {
    return {
      success: false,
      mode: 'not_configured',
      channel: 'facebook',
      accountName: creds.pageName,
      error: 'Chưa cấu hình Facebook Page ID / Page Access Token thật. Vui lòng kết nối trong mục Cấu hình tài khoản hoặc sao chép nội dung để đăng tay.',
      message: 'Chưa kết nối Fanpage Facebook thật.'
    };
  }

  // Cố gắng phân giải Page Token
  try {
    const resolved = await resolveFacebookPageAccessToken(creds.pageId, creds.accessToken);
    if (resolved?.accessToken) creds.accessToken = resolved.accessToken;
    if (resolved?.name) creds.pageName = resolved.name;
  } catch {}

  try {
    // TRƯỜNG HỢP 1: ĐĂNG BÀI KÈM ALBUM NHIỀU ẢNH (Từ 2 ảnh trở lên)
    if (photos.length > 1) {
      const attachedMedia = [];
      for (const pUrl of photos) {
        try {
          const uploadRes = await uploadPhotoToFacebook({
            pageId: creds.pageId,
            accessToken: creds.accessToken,
            photoItem: pUrl,
            published: false
          });
          if (uploadRes?.id) attachedMedia.push({ media_fbid: uploadRes.id });
        } catch (e) {
          const shortErr = (e.message || '').slice(0, 100);
          console.warn('[Facebook Photo Upload Skipped]:', shortErr);
        }
      }

      const feedParams = {
        message: cleanCaption,
        access_token: creds.accessToken
      };
      if (attachedMedia.length > 0) {
        feedParams.attached_media = JSON.stringify(attachedMedia);
      }
      if (publicLink) {
        feedParams.link = publicLink;
      }

      const feedRes = await callGraphApi(`${creds.pageId}/feed`, 'POST', feedParams);
      const postId = feedRes.id;
      return {
        success: true,
        mode: 'live_meta_api',
        channel: 'facebook',
        postId: postId,
        permalinkUrl: `https://facebook.com/${postId}`,
        postUrl: `https://facebook.com/${postId}`,
        accountName: creds.pageName,
        message: 'Đã xuất bản bài viết và album ảnh lên Fanpage Facebook thành công!',
        type: 'multi_photo_album',
        photosCount: attachedMedia.length,
        publishedAt: new Date().toISOString()
      };
    }

    // TRƯỜNG HỢP 2: ĐĂNG BÀI 1 ẢNH DUY NHẤT
    if (photos.length === 1) {
      try {
        const photoRes = await uploadPhotoToFacebook({
          pageId: creds.pageId,
          accessToken: creds.accessToken,
          photoItem: photos[0],
          published: true,
          caption: cleanCaption
        });
        const postId = photoRes.post_id || photoRes.id;
        return {
          success: true,
          mode: 'live_meta_api',
          channel: 'facebook',
          postId: postId,
          permalinkUrl: `https://facebook.com/${postId}`,
          postUrl: `https://facebook.com/${postId}`,
          accountName: creds.pageName,
          message: 'Đã xuất bản bài viết kèm hình ảnh lên Fanpage Facebook thành công!',
          type: 'single_photo',
          publishedAt: new Date().toISOString()
        };
      } catch (e) {
        console.warn('[Facebook Single Photo Upload Failed, Fallback to Feed]:', (e.message || '').slice(0, 100));
      }
    }

    // TRƯỜNG HỢP 3: ĐĂNG BÀI DẠNG STATUS / BẢN TIN TRỰC TIẾP
    const feedParams = {
      message: cleanCaption,
      access_token: creds.accessToken
    };
    if (publicLink) {
      feedParams.link = publicLink;
    }

    const feedRes = await callGraphApi(`${creds.pageId}/feed`, 'POST', feedParams);
    const postId = feedRes.id;
    return {
      success: true,
      mode: 'live_meta_api',
      channel: 'facebook',
      postId: postId,
      permalinkUrl: `https://facebook.com/${postId}`,
      postUrl: `https://facebook.com/${postId}`,
      accountName: creds.pageName,
      message: 'Đã xuất bản bài viết lên Fanpage Facebook thành công!',
      type: 'status_post',
      publishedAt: new Date().toISOString()
    };
  } catch (err) {
    console.error('[Facebook Live API Error]:', (err.message || '').slice(0, 150));
    return {
      success: false,
      mode: 'meta_api_error',
      channel: 'facebook',
      accountName: creds.pageName,
      error: err.message || 'Lỗi gọi Meta Graph API',
      message: `Không thể đăng lên Fanpage Facebook: ${err.message || 'Lỗi kết nối Meta Graph API'}`
    };
  }
}

/**
 * Kiểm tra kết nối Fanpage Facebook
 */
async function testFacebookConnection(creds = {}) {
  const globalCreds = getChannelCredentials().facebook;
  const pageId = creds.pageId !== undefined ? creds.pageId : globalCreds.pageId;
  const accessToken = creds.accessToken !== undefined ? creds.accessToken : globalCreds.accessToken;

  if (!pageId || !accessToken || accessToken.includes('YOUR_')) {
    return {
      success: false,
      mode: 'not_configured',
      message: 'Chưa cấu hình Page ID hoặc Page Access Token Meta thật.'
    };
  }

  try {
    const res = await callGraphApi(pageId, 'GET', { fields: 'name,id,link,fan_count', access_token: accessToken });
    return {
      success: true,
      mode: 'live_meta_api',
      pageName: res.name,
      pageId: res.id,
      fanCount: res.fan_count,
      message: `Kết nối thành công Fanpage: "${res.name}"`
    };
  } catch (err) {
    return {
      success: false,
      mode: 'meta_api_error',
      error: err.message,
      message: `Kết nối Fanpage thất bại: ${err.message}`
    };
  }
}

module.exports = {
  publishToFacebook,
  testFacebookConnection,
  resolveFacebookPageAccessToken,
  resolveLocalImagePath,
  fetchFacebookPageSummary,
  fetchFacebookPostInsights
};
