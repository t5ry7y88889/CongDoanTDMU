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
const { getChannelCredentials, getAccountById } = require('./dichVuCauHinhKenh.service');
const zaloBotService = require('./dichVuZaloBot.service');

/**
 * Gửi tin nhắn qua Zalo Open API (OA)
 */
function callZaloApi(endpoint, body, accessToken) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(body);
    const url = new URL(`https://openapi.zalo.me/v3.0/oa/${endpoint}`);

    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'access_token': accessToken,
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error !== 0) {
            reject(new Error(`Zalo API Error [${parsed.error}]: ${parsed.message}`));
          } else {
            resolve(parsed);
          }
        } catch {
          reject(new Error(`Phản hồi Zalo không hợp lệ: ${data.slice(0, 200)}`));
        }
      });
    });

    req.on('error', err => reject(err));
    req.write(postData);
    req.end();
  });
}

/**
 * Phát hành bản tin tới Zalo (Hỗ trợ cả Zalo OA và Zalo Cá nhân/Nhóm)
 */
async function publishToZaloOA({ content, title, articleId, imageUrl, accountId, accountConfig, recipientUserId }) {
  const account = accountConfig || getAccountById('zalo', accountId);
  const globalCreds = getChannelCredentials().zalo;

  const targetUserId = (recipientUserId || account.recipientUserId || '').trim();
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

    const res = await callZaloApi('message/cs', payload, oaAccessToken);
    return {
      success: true,
      channel: 'zalo',
      mode: 'official_account',
      accountName: account.name || 'Zalo OA Công đoàn TDMU',
      messageId: res.data?.message_id || `zalo_oa_${Date.now()}`,
      message: 'Đã gửi bản tin qua Zalo Official Account thành công.',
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
    const res = await callZaloApi('getoa', {}, accessToken);
    return {
      success: true,
      mode: 'live_zalo_oa',
      oaName: res.data?.name || 'Zalo OA Công đoàn TDMU',
      oaId: res.data?.oa_id,
      message: `Kết nối thành công Zalo OA: ${res.data?.name}`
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
  testZaloConnection
};
