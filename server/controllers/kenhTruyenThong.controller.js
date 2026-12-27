/**
 * Channel Controller - Xử lý API Phát hành Đa Kênh (Facebook, Zalo, Lập Lịch)
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 */

const {
  getChannelCredentials,
  saveChannelCredentials,
  getChannelAccounts,
  saveChannelAccount,
  deleteChannelAccount,
  getAccountById
} = require('../services/dichVuCauHinhKenh.service');

const {
  publishToFacebook,
  testFacebookConnection,
  resolveFacebookPageAccessToken
} = require('../services/dichVuFacebook.service');

const {
  publishToZaloOA,
  testZaloConnection
} = require('../services/dichVuZalo.service');

const {
  publishMultiChannel,
  createScheduledPost,
  getScheduledPosts,
  cancelScheduledPost
} = require('../services/dichVuDaKenh.service');

const dichVuZaloBot = require('../services/dichVuZaloBot.service');

function maskToken(token) {
  if (!token || typeof token !== 'string') return '';
  const trimmed = token.trim();
  if (!trimmed || trimmed.includes('YOUR_')) return '';
  if (trimmed.length <= 8) return '***';
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

function isMaskedTokenPlaceholder(token) {
  if (typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (!trimmed) return false;
  return trimmed.includes('...') || trimmed.includes('***');
}

function isMaskedOrEmptyToken(token) {
  if (token === undefined || token === null) return true;
  const trimmed = String(token).trim();
  if (!trimmed) return true;
  return isMaskedTokenPlaceholder(trimmed);
}

function sanitizeAccount(acc = {}) {
  const { accessToken, userToken, appSecret, secret, ...rest } = acc;
  const hasToken = Boolean(accessToken && String(accessToken).trim() && !String(accessToken).includes('YOUR_'));
  const hasUserToken = Boolean(userToken && String(userToken).trim() && !String(userToken).includes('YOUR_'));
  return {
    ...rest,
    hasToken,
    tokenPreview: hasToken ? maskToken(accessToken) : '',
    hasUserToken,
    ...(appSecret !== undefined ? { hasAppSecret: Boolean(appSecret) } : {}),
    ...(secret !== undefined ? { hasSecret: Boolean(secret) } : {})
  };
}

function sanitizeAccountsMap(map = {}) {
  return {
    facebook: Array.isArray(map.facebook) ? map.facebook.map(sanitizeAccount) : [],
    zalo: Array.isArray(map.zalo) ? map.zalo.map(sanitizeAccount) : []
  };
}

function sanitizeChannelSettings(creds = {}) {
  const fbToken = creds.facebook?.accessToken || '';
  const zaloToken = creds.zalo?.accessToken || '';
  const hasFbToken = Boolean(fbToken && !String(fbToken).includes('YOUR_'));
  const hasZaloToken = Boolean(zaloToken && !String(zaloToken).includes('YOUR_'));
  return {
    facebook: {
      pageId: creds.facebook?.pageId || '',
      pageName: creds.facebook?.pageName || '',
      hasToken: hasFbToken,
      tokenPreview: hasFbToken ? maskToken(fbToken) : '',
      enabled: Boolean(creds.facebook?.enabled)
    },
    zalo: {
      oaId: creds.zalo?.oaId || '',
      oaName: creds.zalo?.oaName || '',
      hasToken: hasZaloToken,
      tokenPreview: hasZaloToken ? maskToken(zaloToken) : '',
      enabled: Boolean(creds.zalo?.enabled)
    },
    web: creds.web || {}
  };
}

// 1. Cấu hình & Tài khoản
function getChannelSettings(req, res) {
  const creds = getChannelCredentials();
  res.json({
    success: true,
    data: sanitizeChannelSettings(creds)
  });
}

function updateChannelSettings(req, res) {
  const current = getChannelCredentials();
  const patch = { ...req.body };
  if (patch.facebook && isMaskedOrEmptyToken(patch.facebook.accessToken)) {
    patch.facebook = { ...patch.facebook, accessToken: current.facebook.accessToken };
  }
  if (patch.zalo && isMaskedOrEmptyToken(patch.zalo.accessToken)) {
    patch.zalo = { ...patch.zalo, accessToken: current.zalo.accessToken };
  }
  const updated = saveChannelCredentials(patch);
  res.json({
    success: true,
    message: 'Đã cập nhật cấu hình API đa kênh thành công',
    data: sanitizeChannelSettings(updated)
  });
}

function getAccounts(req, res) {
  const accounts = getChannelAccounts();
  res.json({ success: true, data: sanitizeAccountsMap(accounts) });
}

async function saveAccount(req, res) {
  try {
    const { channel, account } = req.body;
    if (!channel || !account) {
      return res.status(400).json({ success: false, error: 'Thiếu channel hoặc thông tin account' });
    }
    const existingList = getChannelAccounts()[channel] || [];
    const existing = account.id ? existingList.find((a) => a.id === account.id) : null;
    const accToSave = { ...account };

    // Remove UI-only masked metadata fields so they never pollute stored config
    delete accToSave.hasToken;
    delete accToSave.tokenPreview;
    delete accToSave.hasUserToken;
    delete accToSave.hasAppSecret;
    delete accToSave.hasSecret;

    const hasNewAccessToken = !isMaskedOrEmptyToken(accToSave.accessToken);
    if (!hasNewAccessToken) {
      if (existing) {
        delete accToSave.accessToken;
      } else {
        accToSave.accessToken = '';
      }
    }

    if (isMaskedOrEmptyToken(accToSave.userToken)) {
      if (existing) {
        delete accToSave.userToken;
      } else if (accToSave.userToken !== undefined) {
        delete accToSave.userToken;
      }
    }

    const effectivePageId = accToSave.pageId || existing?.pageId || '';
    if (channel === 'facebook' && effectivePageId && hasNewAccessToken) {
      try {
        const resolved = await resolveFacebookPageAccessToken(effectivePageId, accToSave.accessToken);
        if (resolved?.accessToken) {
          accToSave.userToken = accToSave.accessToken;
          accToSave.accessToken = resolved.accessToken;
          if (resolved.name || resolved.pageName) {
            accToSave.pageName = resolved.name || resolved.pageName;
          }
        }
      } catch {}
    }

    const updatedList = saveChannelAccount({ channel, account: accToSave });
    res.json({
      success: true,
      message: `Đã lưu tài khoản "${accToSave.name || existing?.name || 'Mới'}" thành công!`,
      data: sanitizeAccountsMap(updatedList)
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

function deleteAccount(req, res) {
  try {
    const { channel, id } = req.params;
    const updatedList = deleteChannelAccount({ channel, accountId: id });
    res.json({
      success: true,
      message: 'Đã xóa tài khoản thành công',
      data: sanitizeAccountsMap(updatedList)
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function testConnection(req, res) {
  try {
    const channel = req.body?.channel || req.query?.channel;
    const accountId = req.body?.accountId || req.query?.accountId;
    const useStoredCredentials = req.body?.useStoredCredentials === true;
    const hasExplicitCredentials = req.body?.credentials !== undefined && req.body?.credentials !== null;
    const stored = getAccountById(channel, accountId);

    let creds;
    if (useStoredCredentials || !hasExplicitCredentials) {
      creds = { ...stored };
      if (hasExplicitCredentials && typeof req.body.credentials === 'object') {
        const provided = req.body.credentials;
        if (provided.pageId && String(provided.pageId).trim()) creds.pageId = String(provided.pageId).trim();
        if (provided.oaId && String(provided.oaId).trim()) creds.oaId = String(provided.oaId).trim();
        if (provided.accessToken && !isMaskedOrEmptyToken(provided.accessToken)) {
          creds.accessToken = String(provided.accessToken).trim();
        }
      }
    } else {
      creds = { ...req.body.credentials };
      if (isMaskedTokenPlaceholder(creds.accessToken)) {
        creds.accessToken = stored.accessToken || '';
        if (creds.pageId === undefined && stored.pageId) creds.pageId = stored.pageId;
        if (creds.oaId === undefined && stored.oaId) creds.oaId = stored.oaId;
      } else {
        if (creds.accessToken === undefined) creds.accessToken = '';
        if (channel === 'facebook' && creds.pageId === undefined) creds.pageId = '';
        if (channel === 'zalo' && creds.oaId === undefined) creds.oaId = '';
      }
    }

    if (channel === 'facebook') return res.json(await testFacebookConnection(creds));
    if (channel === 'zalo') return res.json(await testZaloConnection(creds));
    return res.json({ success: false, message: `Kênh không xác định: ${channel}` });
  } catch (err) {
    return res.status(500).json({ success: false, error: err?.message || 'Lỗi kiểm tra kết nối kênh truyền thông' });
  }
}

// 2. Xuất bản trực tiếp Facebook & Zalo
async function publishFacebookDirect(req, res) {
  try {
    const result = await publishToFacebook(req.body);
    res.json({
      success: true,
      message: result.message || 'Đã đăng bài lên Fanpage Facebook thành công!',
      data: result
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function publishZaloDirect(req, res) {
  try {
    const result = await publishToZaloOA(req.body);
    res.json({
      success: true,
      message: result.message || 'Đã gửi bản tin qua Zalo thành công!',
      data: result
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function publishZaloGroup(req, res) {
  try {
    const result = await dichVuZaloBot.sendToGroup(req.body);
    res.json({ success: true, message: result.message, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

// 3. Xuất bản đồng thời đa kênh (Omnichannel)
async function publishOmnichannelNow(req, res) {
  try {
    const { articleId, channels, facebook, zalo, web, scheduledAt } = req.body;
    const result = await publishMultiChannel({
      channels: channels || ['web'],
      articleId,
      title: web?.title,
      sapo: web?.summary,
      content: web?.content,
      fbCaption: facebook?.caption,
      fbPhotos: facebook?.photos || (facebook?.imageUrl ? [facebook.imageUrl] : []),
      zaloText: zalo?.content,
      zaloPhoto: zalo?.imageUrl,
      scheduledAt
    });
    res.json({ success: true, message: 'Phát hành đa kênh hoàn tất', data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

// 4. Lập lịch hẹn giờ
async function getSchedules(req, res) {
  try {
    const list = await getScheduledPosts();
    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function createSchedule(req, res) {
  try {
    const item = await createScheduledPost(req.body);
    res.json({ success: true, message: 'Đã lên lịch thành công', data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function cancelSchedule(req, res) {
  try {
    const ok = await cancelScheduledPost(req.params.id);
    if (!ok) return res.status(404).json({ success: false, message: 'Không tìm thấy lịch hẹn' });
    res.json({ success: true, message: 'Đã hủy lịch hẹn thành công' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

module.exports = {
  getChannelSettings,
  updateChannelSettings,
  getAccounts,
  saveAccount,
  deleteAccount,
  testConnection,
  publishFacebookDirect,
  publishZaloDirect,
  publishZaloGroup,
  publishOmnichannelNow,
  getSchedules,
  createSchedule,
  cancelSchedule
};
