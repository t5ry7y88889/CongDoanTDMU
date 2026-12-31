/**
 * Dịch vụ Tích Hợp Zalo Official Account & Zalo Bot Tự Động
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 *
 * Chức năng:
 *  - Gửi bản tin qua Zalo OA (Zalo Open API)
 *  - Gửi bản tin qua Bot tự động (Zalo Webhook / Group Bot)
 *  - Tạo đường link chia sẻ Zalo 1-click
 */

const https = require('https');
const {
  getChannelCredentials,
  getAccountById,
  saveChannelAccount
} = require('./dichVuCauHinhKenh.service');
const zaloBotService = require('./dichVuZaloBot.service');

/**
 * Nhận diện lỗi Zalo OA Access Token đã hết hạn hoặc không hợp lệ (-216, -124)
 */
function isZaloTokenExpiredError(err) {
  if (!err) return false;
  const numericCode = Number(err.zaloErrorCode ?? err.errorCode ?? err.code);
  if (numericCode === -216 || numericCode === -124) return true;
  const msg = typeof err === 'string' ? err : String(err.message || '');
  if (/\[-(216|124)\]/.test(msg)) return true;
  return /access\s*token.*expired/i.test(msg);
}

/**
 * Làm mới Zalo OA Access Token bằng Refresh Token (Zalo OAuth v4)
 */
function refreshZaloOaAccessToken({ appId, appSecret, refreshToken } = {}) {
  const cleanAppId = String(appId || '').trim();
  const cleanSecret = String(appSecret || '').trim();
  const cleanRefresh = String(refreshToken || '').trim();

  if (!cleanAppId || !cleanSecret || !cleanRefresh) {
    return Promise.reject(new Error('Thiếu appId, appSecret hoặc refreshToken để làm mới Zalo OA Access Token.'));
  }

  const formBody = new URLSearchParams({
    refresh_token: cleanRefresh,
    app_id: cleanAppId,
    grant_type: 'refresh_token'
  }).toString();

  return new Promise((resolve, reject) => {
    const url = new URL('https://oauth.zaloapp.com/v4/oa/access_token');
    const headers = {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(formBody),
      secret_key: cleanSecret
    };

    const req = https.request(url, { method: 'POST', headers, timeout: 8000 }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (!parsed || parsed.error || !parsed.access_token) {
            const errCode = parsed?.error ?? res.statusCode ?? 'unknown';
            const errMsg = parsed?.error_description || parsed?.error_name || parsed?.message || 'Làm mới Zalo OA Access Token thất bại';
            const err = new Error(`Zalo OAuth Refresh Error [${errCode}]: ${errMsg}`);
            err.zaloErrorCode = parsed?.error;
            reject(err);
            return;
          }
          resolve({
            accessToken: String(parsed.access_token).trim(),
            refreshToken: parsed.refresh_token ? String(parsed.refresh_token).trim() : cleanRefresh,
            expiresIn: parsed.expires_in ? Number(parsed.expires_in) : undefined
          });
        } catch {
          reject(new Error(`Phản hồi làm mới token Zalo không hợp lệ (HTTP ${res.statusCode || 0})`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('Hết thời gian chờ làm mới Zalo OA Access Token (timeout 8s)'));
    });
    req.on('error', (err) => reject(err));
    req.write(formBody);
    req.end();
  });
}

async function tryRefreshZaloToken(account = {}, globalCreds = {}) {
  const appId = String(account?.appId || globalCreds?.appId || process.env.ZALO_APP_ID || '').trim();
  const appSecret = String(account?.appSecret || globalCreds?.appSecret || process.env.ZALO_APP_SECRET || '').trim();
  const refreshToken = String(account?.refreshToken || globalCreds?.refreshToken || process.env.ZALO_REFRESH_TOKEN || '').trim();

  if (
    !appId || appId.includes('YOUR_') ||
    !appSecret || appSecret.includes('YOUR_') ||
    !refreshToken || refreshToken.includes('YOUR_')
  ) {
    return null;
  }

  const rotated = await refreshZaloOaAccessToken({ appId, appSecret, refreshToken });
  if (account?.id && rotated?.accessToken) {
    saveChannelAccount({
      channel: 'zalo',
      account: {
        id: account.id,
        accessToken: rotated.accessToken,
        refreshToken: rotated.refreshToken
      }
    });
  }
  return rotated;
}

/**
 * Gọi Zalo Open API (hỗ trợ cả GET cho getoa v2.0 và POST cho message/cs v3.0)
 */
function callZaloApi(endpoint, body = null, accessToken = '', { method = 'POST', baseUrl = 'https://openapi.zalo.me/v3.0/oa/' } = {}) {
  return new Promise((resolve, reject) => {
    const isGet = String(method).toUpperCase() === 'GET';
    const postData = !isGet && body ? JSON.stringify(body) : '';
    const url = new URL(`${baseUrl}${endpoint}`);

    const headers = {
      access_token: accessToken
    };
    if (!isGet) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = https.request(url, { method: isGet ? 'GET' : 'POST', headers, timeout: 8000 }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error !== 0) {
            const err = new Error(`Zalo API Error [${parsed.error}]: ${parsed.message || 'Unknown error'}`);
            err.zaloErrorCode = parsed.error;
            reject(err);
          } else {
            resolve(parsed);
          }
        } catch {
          reject(new Error(`Phản hồi Zalo không hợp lệ: ${data.slice(0, 200)}`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('Hết thời gian chờ phản hồi từ máy chủ Zalo (timeout 8s)'));
    });
    req.on('error', err => reject(err));
    if (postData) req.write(postData);
    req.end();
  });
}

/**
 * Phát hành bản tin tới Zalo (Hỗ trợ cả Zalo OA và Zalo Cá nhân/Nhóm)
 */
async function publishToZaloOA({ content, title, articleId, imageUrl, accountId, accountConfig, recipientUserId }) {
  const account = accountConfig || getAccountById('zalo', accountId);
  const globalCreds = getChannelCredentials().zalo;

  const targetUserId = (recipientUserId || account.recipientUserId || globalCreds.recipientUserId || process.env.ZALO_RECIPIENT_USER_ID || '').trim();
  const cleanContent = (content || title || 'Thông báo từ Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một').trim();
  const targetUrl = `${getChannelCredentials().web.domain}/bai-viet?id=${articleId || ''}`;
  const zaloShareUrl = `https://zalo.me/share?url=${encodeURIComponent(targetUrl)}&title=${encodeURIComponent(title || cleanContent.slice(0, 100))}`;

  // CHẾ ĐỘ 1: GỬI QUA BOT ZALO ĐÃ ĐĂNG NHẬP THẬT (ZCA-JS GROUP BOT)
  if (zaloBotService && zaloBotService.api) {
    const groupLink = (account.groupLink || '').trim();
    const groupId = (account.groupId || '').trim();
    if (!groupLink && !groupId) {
      return {
        success: false,
        channel: 'zalo',
        mode: 'missing_group_target',
        error: 'Chưa cấu hình liên kết hoặc mã nhóm Zalo tiếp nhận.',
        message: 'Chưa cấu hình nhóm Zalo đích. Vui lòng nhập link nhóm trong cấu hình kênh Zalo.',
        zaloShare: zaloShareUrl
      };
    }
    try {
      const botRes = await zaloBotService.sendToGroup({
        groupId,
        groupLink,
        content: `${cleanContent}\n\nXem chi tiết: ${targetUrl}`,
        imageUrl,
        articleTitle: title,
        articleId
      });
      return {
        success: true,
        channel: 'zalo',
        mode: 'zalo_bot_auto',
        deliveryMethod: 'zalo_group_bot',
        botName: zaloBotService.botInfo?.name || 'Bot Zalo Công đoàn',
        messageId: botRes.messageId || `zalo_bot_${Date.now()}`,
        message: `Đã gửi bài viết vào Nhóm Zalo qua tài khoản "${zaloBotService.botInfo?.name || 'Bot Công đoàn'}".`,
        groupName: botRes.groupName || account.groupName || 'Nhóm Zalo Công đoàn TDMU',
        targetUrl,
        zaloShare: zaloShareUrl,
        publishedAt: new Date().toISOString()
      };
    } catch (botErr) {
      return {
        success: false,
        channel: 'zalo',
        mode: 'zalo_bot_error',
        error: botErr.message,
        message: `Gửi tin qua Zalo Bot thất bại: ${botErr.message}`,
        targetUrl,
        zaloShare: zaloShareUrl
      };
    }
  }

  // CHẾ ĐỘ 2: GỬI QUA ZALO OFFICIAL ACCOUNT (OA) THẬT
  const oaAccessToken = (account.accessToken || globalCreds.accessToken || '').trim();
  if (!oaAccessToken || oaAccessToken.includes('YOUR_') || !targetUserId) {
    return {
      success: false,
      channel: 'zalo',
      mode: 'not_configured',
      accountName: account.name || 'Zalo Công đoàn TDMU',
      error: 'Chưa kết nối phiên Zalo Bot (QR) và chưa cấu hình Zalo OA Access Token + người nhận hợp lệ.',
      message: 'Chưa kết nối kênh Zalo thật. Vui lòng quét QR kết nối Zalo hoặc cấu hình Zalo OA Token, hoặc dùng nút sao chép để gửi tay.',
      targetUrl,
      zaloShare: zaloShareUrl
    };
  }

  try {
    const payload = {
      recipient: { user_id: targetUserId },
      message: {
        text: `${cleanContent}\n\nChi tiết bài viết: ${targetUrl}`
      }
    };

    let res;
    let tokenRefreshed = false;
    try {
      res = await callZaloApi('message/cs', payload, oaAccessToken);
    } catch (firstErr) {
      if (!isZaloTokenExpiredError(firstErr)) throw firstErr;
      const rotated = await tryRefreshZaloToken(account, globalCreds);
      if (!rotated?.accessToken) throw firstErr;
      tokenRefreshed = true;
      res = await callZaloApi('message/cs', payload, rotated.accessToken);
    }

    return {
      success: true,
      channel: 'zalo',
      mode: 'official_account',
      accountName: account.name || 'Zalo OA Công đoàn TDMU',
      messageId: res.data?.message_id || `zalo_oa_${Date.now()}`,
      message: tokenRefreshed
        ? 'Đã tự động làm mới Zalo OA Access Token và gửi bản tin thành công.'
        : 'Đã gửi bản tin qua Zalo Official Account thành công.',
      tokenRefreshed,
      targetUrl,
      zaloShare: zaloShareUrl,
      publishedAt: new Date().toISOString()
    };
  } catch (err) {
    return {
      success: false,
      channel: 'zalo',
      mode: 'zalo_oa_error',
      accountName: account.name || 'Zalo OA Công đoàn TDMU',
      error: err.message,
      message: `Gửi bản tin Zalo OA thất bại: ${err.message}`,
      targetUrl,
      zaloShare: zaloShareUrl
    };
  }
}

/**
 * Kiểm tra kết nối Zalo (Bot QR hoặc Zalo OA)
 */
async function testZaloConnection(creds = {}) {
  if (zaloBotService && zaloBotService.api) {
    return {
      success: true,
      mode: 'zalo_bot_auto',
      message: `Bot Zalo đang kết nối (${zaloBotService.botInfo?.name || 'Zalo Công đoàn'}).`
    };
  }

  const globalCreds = getChannelCredentials().zalo;
  const accessToken = (creds.accessToken !== undefined ? creds.accessToken : (globalCreds.accessToken || '')).trim();

  if (!accessToken || accessToken.includes('YOUR_')) {
    return {
      success: false,
      mode: 'not_configured',
      message: 'Chưa kết nối phiên Zalo Bot (QR) và chưa nhập Zalo OA Access Token thật.'
    };
  }

  try {
    let res;
    let tokenRefreshed = false;
    try {
      res = await callZaloApi('getoa', null, accessToken, {
        method: 'GET',
        baseUrl: 'https://openapi.zalo.me/v2.0/oa/'
      });
    } catch (firstErr) {
      if (!isZaloTokenExpiredError(firstErr)) throw firstErr;
      const rotated = await tryRefreshZaloToken(creds, globalCreds);
      if (!rotated?.accessToken) throw firstErr;
      tokenRefreshed = true;
      res = await callZaloApi('getoa', null, rotated.accessToken, {
        method: 'GET',
        baseUrl: 'https://openapi.zalo.me/v2.0/oa/'
      });
    }
    return {
      success: true,
      mode: 'live_zalo_oa',
      oaName: res.data?.name || 'Zalo OA Công đoàn TDMU',
      oaId: res.data?.oa_id,
      tokenRefreshed,
      message: tokenRefreshed
        ? `Đã tự động làm mới token và kết nối thành công Zalo OA: ${res.data?.name || res.data?.oa_id}`
        : `Kết nối thành công Zalo OA: ${res.data?.name || res.data?.oa_id}`
    };
  } catch (err) {
    return {
      success: false,
      mode: 'zalo_oa_error',
      error: err.message,
      message: `Kết nối Zalo OA thất bại: ${err.message}`
    };
  }
}

module.exports = {
  publishToZaloOA,
  testZaloConnection,
  refreshZaloOaAccessToken,
  isZaloTokenExpiredError
};
