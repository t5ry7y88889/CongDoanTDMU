/**
 * ============================================================================
 * TẦNG BẢO MẬT XÁC THỰC & PHÂN QUYỀN TẬP TRUNG (AUTH & RBAC MIDDLEWARE)
 * Công Đoàn Trường Đại Học Thủ Dầu Một (TDMU)
 * ============================================================================
 */

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const BCRYPT_ROUNDS = 10;
let ephemeralDevSecret = null;

function getJwtSecret() {
  const envSecret = (process.env.JWT_SECRET || '').trim();
  if (envSecret && envSecret.length >= 24) {
    return envSecret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      '[FATAL SECURITY] Thiếu biến môi trường JWT_SECRET (>= 24 ký tự) ở chế độ production!'
    );
  }
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
    console.warn(
      '[Security Warning] Chưa cấu hình JWT_SECRET trong .env — đang dùng khóa tạm ngẫu nhiên cho phiên dev hiện tại.'
    );
  }
  return ephemeralDevSecret;
}

function normalizeRole(role) {
  const r = String(role || 'member').trim().toLowerCase();
  if (r === 'admin' || r === 'administrator' || r === 'quantri') return 'admin';
  if (r === 'editor' || r === 'bientap' || r === 'bientapvien') return 'editor';
  if (r === 'moderator' || r === 'duyetbai') return 'moderator';
  if (r === 'contributor' || r === 'congtacvien') return 'contributor';
  if (r === 'branch_leader' || r === 'totruong' || r === 'canbo') return 'branch_leader';
  return 'member';
}

function isBcryptHash(value) {
  return typeof value === 'string' && /^\$2[aby]\$\d{2}\$.{53}$/.test(value);
}

async function hashPassword(plainPassword) {
  if (!plainPassword || typeof plainPassword !== 'string') {
    throw new Error('Mật khẩu không hợp lệ');
  }
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

async function verifyPassword(plainPassword, storedPassword) {
  if (!plainPassword || typeof plainPassword !== 'string' || !storedPassword || typeof storedPassword !== 'string') {
    return { valid: false, needsRehash: false };
  }
  if (storedPassword === 'google_oauth_auth') {
    return { valid: false, needsRehash: false };
  }
  if (isBcryptHash(storedPassword)) {
    const valid = await bcrypt.compare(plainPassword, storedPassword);
    return { valid, needsRehash: false };
  }
  // Tương thích nâng cấp mật khẩu cũ chưa băm trong CSDL hiện có (so sánh hằng thời gian, không chấp nhận mật khẩu rỗng hoặc demo bypass)
  const a = crypto.createHash('sha256').update(plainPassword).digest();
  const b = crypto.createHash('sha256').update(storedPassword).digest();
  const valid = crypto.timingSafeEqual(a, b);
  return { valid, needsRehash: valid };
}

function signAccessToken(user) {
  const payload = {
    id: user.id,
    email: user.email,
    role: normalizeRole(user.role),
    ho_ten: user.ho_ten || user.name || '',
    unit: user.unit || ''
  };
  return jwt.sign(payload, getJwtSecret(), { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
}

function extractBearerToken(req) {
  const authHeader = req.headers && req.headers['authorization'];
  if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function authenticateToken(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Yêu cầu đăng nhập (thiếu Bearer token hợp lệ).'
    });
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    req.user = {
      ...decoded,
      role: normalizeRole(decoded.role)
    };
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'
    });
  }
}

function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    req.user = {
      ...decoded,
      role: normalizeRole(decoded.role)
    };
  } catch {
    req.user = null;
  }
  return next();
}

function requireRole(...allowedRoles) {
  const allowed = allowedRoles.map(normalizeRole);
  return (req, res, next) => {
    if (!req.user) {
      return authenticateToken(req, res, () => {
        if (!allowed.includes(normalizeRole(req.user.role))) {
          return res.status(403).json({
            success: false,
            error: 'Bạn không có quyền thực hiện thao tác này.'
          });
        }
        return next();
      });
    }
    if (!allowed.includes(normalizeRole(req.user.role))) {
      return res.status(403).json({
        success: false,
        error: 'Bạn không có quyền thực hiện thao tác này.'
      });
    }
    return next();
  };
}

const requireAdmin = requireRole('admin');
const requireStaff = requireRole('admin', 'editor', 'moderator', 'contributor', 'branch_leader');

module.exports = {
  getJwtSecret,
  normalizeRole,
  isBcryptHash,
  hashPassword,
  verifyPassword,
  signAccessToken,
  extractBearerToken,
  authenticateToken,
  requireAuth: authenticateToken,
  optionalAuth,
  requireRole,
  requireAdmin,
  requireStaff
};
