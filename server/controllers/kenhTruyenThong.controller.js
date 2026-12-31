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
  testFacebookConnection,
  resolveFacebookPageAccessToken
} = require('../services/dichVuFacebook.service');

const {
  publishToZaloOA,
  testZaloConnection
} = require('../services/dichVuZalo.service');

const {
  assertArticleApprovedForPublish,
  publishMultiChannel,
  createScheduledPost,
  getScheduledPosts,
  cancelScheduledPost
} = require('../services/dichVuDaKenh.service');
const { writeAuditLog } = require('../services/auditLog.service');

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
  const { accessToken, userToken, refreshToken, appSecret, secret, ...rest } = acc;
  const hasToken = Boolean(accessToken && String(accessToken).trim() && !String(accessToken).includes('YOUR_'));
  const hasUserToken = Boolean(userToken && String(userToken).trim() && !String(userToken).includes('YOUR_'));
  const hasRefreshToken = Boolean(refreshToken && String(refreshToken).trim() && !String(refreshToken).includes('YOUR_'));
  return {
    ...rest,
    hasToken,
    tokenPreview: hasToken ? maskToken(accessToken) : '',
    hasUserToken,
    hasRefreshToken,
    refreshTokenPreview: hasRefreshToken ? maskToken(refreshToken) : '',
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

function preserveMaskedSecrets(channelPatch, currentChannel = {}) {
  if (!channelPatch || typeof channelPatch !== 'object') return channelPatch;
  const next = { ...channelPatch };
  for (const secretKey of ['accessToken', 'refreshToken', 'appSecret']) {
    if ((secretKey in next || secretKey === 'accessToken') && isMaskedOrEmptyToken(next[secretKey])) {
      if (currentChannel[secretKey] !== undefined) {
        next[secretKey] = currentChannel[secretKey];
      } else {
        delete next[secretKey];
      }
    }
  }
  return next;
}

function updateChannelSettings(req, res) {
  const current = getChannelCredentials();
  const patch = { ...req.body };
  if (patch.facebook) {
    patch.facebook = preserveMaskedSecrets(patch.facebook, current.facebook);
  }
  if (patch.zalo) {
    patch.zalo = preserveMaskedSecrets(patch.zalo, current.zalo);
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
    if (!['facebook', 'zalo'].includes(channel)) {
      return res.status(400).json({ success: false, error: 'Kênh không hợp lệ. Chỉ chấp nhận facebook hoặc zalo.' });
    }
    const existingList = getChannelAccounts()[channel] || [];
    const existing = account.id ? existingList.find((a) => a.id === account.id) : null;
    const accToSave = { ...account };

    // Remove UI-only masked metadata fields so they never pollute stored config
    delete accToSave.hasToken;
    delete accToSave.tokenPreview;
    delete accToSave.hasUserToken;
    delete accToSave.hasRefreshToken;
    delete accToSave.refreshTokenPreview;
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

    if (isMaskedOrEmptyToken(accToSave.refreshToken)) {
      if (existing) {
        delete accToSave.refreshToken;
      } else if (accToSave.refreshToken !== undefined) {
        delete accToSave.refreshToken;
      }
    }

    if (isMaskedOrEmptyToken(accToSave.userToken)) {
      if (existing) {
        delete accToSave.userToken;
      } else if (accToSave.userToken !== undefined) {
        delete accToSave.userToken;
      }
    }

    if (isMaskedOrEmptyToken(accToSave.appSecret)) {
      if (existing) {
        delete accToSave.appSecret;
      } else if (accToSave.appSecret !== undefined) {
        delete accToSave.appSecret;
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

function hasControlChars(str) {
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function validateZaloGroupLink(rawLink) {
  if (typeof rawLink !== 'string') {
    return { valid: false, error: 'Liên kết nhóm Zalo phải là chuỗi hợp lệ.' };
  }
  const cleanLink = rawLink.trim();
  if (!cleanLink) {
    return { valid: false, error: 'Vui lòng nhập liên kết nhóm Zalo.' };
  }
  if (cleanLink.length > 500 || hasControlChars(cleanLink)) {
    return { valid: false, error: 'Liên kết nhóm Zalo chứa ký tự không hợp lệ hoặc quá dài.' };
  }
  let parsed;
  try {
    parsed = new URL(cleanLink);
  } catch {
    return { valid: false, error: 'Liên kết nhóm Zalo phải là URL HTTPS hợp lệ (ví dụ: https://zalo.me/g/...).' };
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname) {
    return { valid: false, error: 'Chỉ chấp nhận liên kết nhóm Zalo sử dụng giao thức HTTPS hợp lệ.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'zalo.me' && !host.endsWith('.zalo.me')) {
    return { valid: false, error: 'Liên kết nhóm Zalo phải thuộc tên miền zalo.me (ví dụ: https://zalo.me/g/... hoặc https://chat.zalo.me/...).' };
  }
  return { valid: true, value: cleanLink };
}

async function updateZaloGroupLink(req, res) {
  try {
    const check = validateZaloGroupLink(req.body?.groupLink);
    if (!check.valid) {
      return res.status(400).json({ success: false, error: check.error });
    }

    const zaloAccounts = getChannelAccounts().zalo || [];
    const requestedId = typeof req.body?.accountId === 'string' ? req.body.accountId.trim() : '';
    let target = null;
    if (requestedId) {
      target = zaloAccounts.find((a) => a.id === requestedId) || null;
      if (!target) {
        return res.status(404).json({ success: false, error: `Không tìm thấy tài khoản Zalo "${requestedId}".` });
      }
    } else {
      target = zaloAccounts.find((a) => a.isDefault) || zaloAccounts[0] || null;
    }

    if (!target || !target.id) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy tài khoản Zalo để cập nhật liên kết nhóm.' });
    }

    const patch = {
      id: target.id,
      groupLink: check.value
    };
    if (typeof req.body?.groupName === 'string') {
      patch.groupName = req.body.groupName.trim().slice(0, 200);
    }

    const updatedList = saveChannelAccount({ channel: 'zalo', account: patch });

    await writeAuditLog({
      entityType: 'channel_account',
      entityId: String(target.id),
      action: 'update_zalo_group_link',
      actorUser: req.user || null,
      ipAddress: req.ip || null,
      beforeData: {
        groupLink: target.groupLink || '',
        groupName: target.groupName || ''
      },
      afterData: {
        groupLink: patch.groupLink,
        groupName: patch.groupName !== undefined ? patch.groupName : (target.groupName || '')
      }
    });

    return res.json({
      success: true,
      message: 'Đã cập nhật liên kết nhóm Zalo thành công.',
      data: sanitizeAccountsMap(updatedList)
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// 2. Xuất bản trực tiếp Zalo

async function publishZaloDirect(req, res) {
  try {
    await assertArticleApprovedForPublish(req.body?.articleId, ['zalo']);
    const result = await publishToZaloOA(req.body);
    res.status(result.success ? 200 : 400).json({
      success: Boolean(result.success),
      message: result.message || (result.success ? 'Đã gửi bản tin qua Zalo thành công!' : 'Gửi bản tin qua Zalo thất bại.'),
      ...(result.success ? {} : { error: result.error || result.message }),
      data: result
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, code: err.code || undefined, error: err.message });
  }
}

async function publishZaloGroup(req, res) {
  try {
    await assertArticleApprovedForPublish(req.body?.articleId, ['zalo']);
    const result = await dichVuZaloBot.sendToGroup(req.body);
    res.json({ success: true, message: result.message, data: result });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, code: err.code || undefined, error: err.message });
  }
}

// 3. Xuất bản đồng thời đa kênh (Omnichannel)
async function publishOmnichannelNow(req, res) {
  try {
    const {
      articleId, channels, facebook, zalo, web, scheduledAt,
      facebookAccountId, zaloAccountId
    } = req.body || {};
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
      facebookAccountId: facebookAccountId || null,
      zaloAccountId: zaloAccountId || null,
      scheduledAt,
      actorUser: req.user || null
    });
    res.json({ success: true, message: 'Phát hành đa kênh hoàn tất', data: result });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, code: err.code || undefined, error: err.message });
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
    const item = await createScheduledPost({ ...req.body, actorUser: req.user || null });
    res.json({ success: true, message: 'Đã lên lịch thành công', data: item });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, code: err.code || undefined, error: err.message });
  }
}

async function cancelSchedule(req, res) {
  try {
    const ok = await cancelScheduledPost(req.params.id);
    if (!ok) return res.status(404).json({ success: false, message: 'Không tìm thấy lịch hẹn' });
    await writeAuditLog({
      entityType: 'publish_job',
      entityId: String(req.params.id),
      action: 'schedule_cancelled',
      actorUser: req.user || null
    });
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
  updateZaloGroupLink,
  testConnection,
  publishZaloDirect,
  publishZaloGroup,
  publishOmnichannelNow,
  getSchedules,
  createSchedule,
  cancelSchedule
};
