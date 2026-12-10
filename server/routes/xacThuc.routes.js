/**
 * ============================================================================
 * ĐỒ ÁN CHUYÊN NGÀNH: HỆ THỐNG TRUYỀN THÔNG CÔNG ĐOÀN ĐH THỦ DẦU MỘT
 * ============================================================================
 * File: server/routes/xacThuc.routes.js
 * Chức năng: Cổng xác thực tập trung (SSO / Portal Auth), Quản lý hồ sơ cá nhân,
 *            Đăng ký, Đăng nhập thường & Google 1-Tap OAuth, Tủ sách đọc sau.
 * ============================================================================
 */

const express = require('express');
const https = require('https');
const router = express.Router();
const {
  authenticateToken,
  signAccessToken,
  hashPassword,
  verifyPassword,
  normalizeRole
} = require('../middleware/auth.middleware');
const {
  getUserByEmailFromDb,
  getUserByIdFromDb,
  createUserInDb,
  updateUserProfileInDb,
  updateUserPasswordInDb,
  updateUserLastLoginInDb,
  getBookmarksFromDb,
  insertBookmarkToDb,
  deleteBookmarkFromDb,
  getUserActivityFromDb
} = require('../mssql_db');

// 16 Tổ Công Đoàn Cơ Sở Trường Đại học Thủ Dầu Một chuẩn hóa
const TO_CONG_DOAN_LIST = [
  'Tổ Công đoàn 1 - Khối Hiệu Bộ',
  'Tổ Công đoàn 2 - Phòng Đào Tạo & Khảo Thí',
  'Tổ Công đoàn 3 - Viện Công Nghệ Số',
  'Tổ Công đoàn 4 - Khoa Khoa Học Tự Nhiên',
  'Tổ Công đoàn 5 - Khoa Khoa Học Xã Hội',
  'Tổ Công đoàn 6 - Khoa Kinh Tế',
  'Tổ Công đoàn 7 - Khoa Ngoại Ngữ',
  'Tổ Công đoàn 8 - Khoa Kỹ Thuật Công Nghệ',
  'Tổ Công đoàn 9 - Khoa Kiến Trúc',
  'Tổ Công đoàn 10 - Khoa Sư Phạm',
  'Tổ Công đoàn 11 - Khoa Luật',
  'Tổ Công đoàn 12 - Viện Đào Tạo Sau Đại Học',
  'Tổ Công đoàn 13 - Trung Tâm Học Liệu & CNTT',
  'Tổ Công đoàn 14 - Phòng Công Tác Sinh Viên',
  'Tổ Công đoàn 15 - Phòng Quản Trị & Cơ Sở Vật Chất',
  'Tổ Công đoàn 16 - Trung Tâm Ngoại Ngữ - Tin Học'
];

function verifyGoogleIdToken(idToken) {
  return new Promise((resolve, reject) => {
    const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
    https.get(url, (resp) => {
      let body = '';
      resp.on('data', (chunk) => { body += chunk; });
      resp.on('end', () => {
        if (resp.statusCode !== 200) {
          return reject(new Error('Google token không hợp lệ hoặc đã hết hạn'));
        }
        try {
          resolve(JSON.parse(body));
        } catch {
          reject(new Error('Không thể đọc phản hồi xác thực từ Google'));
        }
      });
    }).on('error', reject);
  });
}

function getRoleDisplayName(role) {
  const r = normalizeRole(role);
  if (r === 'admin') return 'Quản Trị Viên Hệ Thống';
  if (r === 'editor') return 'Biên Tập Viên Tin Bài';
  if (r === 'moderator') return 'Kiểm Duyệt Viên';
  if (r === 'contributor') return 'Cộng Tác Viên Truyền Thông';
  if (r === 'branch_leader') return 'Tổ Trưởng Công Đoàn';
  return 'Đoàn Viên Công Đoàn';
}

function formatSafeUser(user) {
  const role = normalizeRole(user.role);
  return {
    id: user.id,
    ho_ten: user.ho_ten || user.name || '',
    email: user.email,
    role,
    roleName: getRoleDisplayName(role),
    unit: user.unit || 'Trường Đại học Thủ Dầu Một',
    phone: user.phone || user.so_dien_thoai || '',
    avatar: user.avatar || user.avatar_url || '/images/default-avatar.svg',
    position: user.position || user.chuc_vu || 'Đoàn viên công đoàn',
    bio: user.bio || '',
    created_at: user.created_at || user.ngay_tao || new Date().toISOString()
  };
}

// ----------------------------------------------------------------------------
// 1. LẤY DANH SÁCH 16 TỔ CÔNG ĐOÀN (GET /api/auth/branches)
// ----------------------------------------------------------------------------
router.get('/branches', (req, res) => {
  return res.json({
    success: true,
    data: TO_CONG_DOAN_LIST
  });
});

// ----------------------------------------------------------------------------
// 2. ĐĂNG NHẬP THƯỜNG (POST /api/auth/login)
// ----------------------------------------------------------------------------
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập đầy đủ Email và Mật khẩu!' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await getUserByEmailFromDb(normalizedEmail);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Email hoặc mật khẩu không chính xác!'
      });
    }

    if (user.active === false || user.active === 0 || user.is_active === false || user.is_active === 0) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản đã bị khóa. Vui lòng liên hệ Ban Quản Trị Công Đoàn TDMU.'
      });
    }

    const { valid, needsRehash } = await verifyPassword(String(password), user.password);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Email hoặc mật khẩu không chính xác!' });
    }

    if (needsRehash && user.id) {
      try {
        const hashed = await hashPassword(String(password));
        await updateUserPasswordInDb(user.id, hashed);
      } catch (rehashErr) {
        console.warn('[Auth] Không thể tự động nâng cấp băm mật khẩu:', rehashErr.message);
      }
    }

    if (user.id) {
      await updateUserLastLoginInDb(user.id);
    }

    const safeUser = formatSafeUser(user);
    const token = signAccessToken(safeUser);

    return res.json({
      success: true,
      message: `Đăng nhập Cổng thông tin thành công! Xin chào ${safeUser.ho_ten} (${safeUser.roleName})`,
      token,
      user: safeUser
    });
  } catch (err) {
    console.error('Lỗi API /api/auth/login:', err);
    return res.status(500).json({ success: false, message: 'Lỗi máy chủ xác thực.' });
  }
});

// ----------------------------------------------------------------------------
// 3. ĐĂNG KÝ TÀI KHOẢN ĐOÀN VIÊN MỚI (POST /api/auth/register)
// ----------------------------------------------------------------------------
router.post('/register', async (req, res) => {
  try {
    const { ho_ten, email, password, phone, unit } = req.body || {};

    if (!ho_ten || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Họ tên, địa chỉ Email và Mật khẩu là thông tin bắt buộc!'
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu phải có tối thiểu 6 ký tự!'
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Định dạng địa chỉ Email không hợp lệ!'
      });
    }

    const existing = await getUserByEmailFromDb(normalizedEmail);
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'Email này đã được đăng ký trên hệ thống Công đoàn TDMU!'
      });
    }

    // Luôn cấp quyền mặc định Member; chỉ Admin mới được nâng quyền trong trang quản trị
    const assignedRole = 'Member';
    const hashedPassword = await hashPassword(String(password));
    const newUser = await createUserInDb({
      ho_ten: String(ho_ten).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: assignedRole,
      unit: unit ? String(unit).trim() : 'Tổ Công đoàn 3 - Viện Công Nghệ Số',
      phone: phone ? String(phone).trim() : '',
      avatar: '/images/default-avatar.svg',
      position: 'Đoàn viên công đoàn'
    });

    const safeUser = formatSafeUser(newUser);
    const token = signAccessToken(safeUser);

    return res.status(201).json({
      success: true,
      message: `Đăng ký tài khoản đoàn viên thành công! Xin chào ${safeUser.ho_ten}`,
      token,
      user: safeUser
    });
  } catch (err) {
    console.error('Lỗi API /api/auth/register:', err);
    return res.status(500).json({ success: false, message: 'Lỗi đăng ký tài khoản.' });
  }
});

// ----------------------------------------------------------------------------
// 4. XÁC THỰC GOOGLE SIGN-IN / ONE TAP (POST /api/auth/google)
// ----------------------------------------------------------------------------
router.post('/google', async (req, res) => {
  try {
    const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    if (!clientId) {
      return res.status(501).json({
        success: false,
        message: 'Đăng nhập Google OAuth chưa được kích hoạt trên máy chủ (thiếu GOOGLE_CLIENT_ID).'
      });
    }

    const { credential } = req.body || {};
    if (!credential || typeof credential !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Thiếu mã xác thực Google ID Token hợp lệ!'
      });
    }

    const verified = await verifyGoogleIdToken(credential);
    if (!verified || verified.aud !== clientId || verified.email_verified !== 'true' || !verified.email) {
      return res.status(401).json({
        success: false,
        message: 'Google ID Token không khớp ứng dụng hoặc email chưa được xác minh!'
      });
    }

    const normalizedEmail = String(verified.email).trim().toLowerCase();
    const name = verified.name || verified.given_name || 'Đoàn viên Công đoàn';
    const picture = verified.picture || '';
    const googleId = verified.sub || '';

    let user = await getUserByEmailFromDb(normalizedEmail);

    if (user) {
      if (user.active === false || user.active === 0 || user.is_active === false || user.is_active === 0) {
        return res.status(403).json({
          success: false,
          message: 'Tài khoản đã bị khóa. Vui lòng liên hệ Ban Quản Trị.'
        });
      }
      if (!user.avatar && picture) {
        await updateUserProfileInDb(user.id, { avatar: picture });
        user.avatar = picture;
      }
      await updateUserLastLoginInDb(user.id);
    } else {
      user = await createUserInDb({
        ho_ten: name,
        email: normalizedEmail,
        role: 'Member',
        unit: 'Tổ Công đoàn 3 - Viện Công Nghệ Số',
        position: 'Đoàn viên công đoàn',
        avatar: picture || '/images/default-avatar.svg',
        google_id: googleId,
        password: 'google_oauth_auth'
      });
    }

    const safeUser = formatSafeUser(user);
    const token = signAccessToken(safeUser);

    return res.json({
      success: true,
      message: `Đăng nhập Google thành công! Xin chào ${safeUser.ho_ten} (${safeUser.roleName})`,
      token,
      user: safeUser
    });
  } catch (err) {
    console.error('Lỗi API /api/auth/google:', err);
    return res.status(401).json({ success: false, message: 'Xác thực Google thất bại.' });
  }
});

// ----------------------------------------------------------------------------
// 5. LẤY HỒ SƠ PHIÊN ĐĂNG NHẬP HIỆN TẠI (GET /api/auth/me)
// ----------------------------------------------------------------------------
router.get('/me', authenticateToken, async (req, res) => {
  try {
    let user = null;
    if (req.user.id) {
      user = await getUserByIdFromDb(req.user.id);
    }
    if (!user && req.user.email) {
      user = await getUserByEmailFromDb(req.user.email);
    }

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông tin tài khoản trên hệ thống!'
      });
    }

    return res.json({
      success: true,
      user: formatSafeUser(user)
    });
  } catch (err) {
    console.error('Lỗi API /api/auth/me:', err);
    return res.status(500).json({ success: false, message: 'Lỗi tải hồ sơ cá nhân.' });
  }
});

// ----------------------------------------------------------------------------
// 6. CẬP NHẬT HỒ SƠ CÁ NHÂN (PUT /api/auth/profile)
// ----------------------------------------------------------------------------
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { ho_ten, phone, unit, position, bio, avatar, oldPassword, newPassword } = req.body || {};

    const currentUser = await getUserByIdFromDb(userId);
    if (!currentUser) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng!' });
    }

    if (newPassword) {
      if (String(newPassword).length < 6) {
        return res.status(400).json({ success: false, message: 'Mật khẩu mới phải có tối thiểu 6 ký tự!' });
      }
      if (currentUser.password && currentUser.password !== 'google_oauth_auth') {
        const check = await verifyPassword(String(oldPassword || ''), currentUser.password);
        if (!check.valid) {
          return res.status(400).json({ success: false, message: 'Mật khẩu cũ không chính xác!' });
        }
      }
      const hashedNew = await hashPassword(String(newPassword));
      await updateUserPasswordInDb(userId, hashedNew);
    }

    await updateUserProfileInDb(userId, {
      ho_ten,
      phone,
      unit,
      position,
      bio,
      avatar
    });

    const updatedUser = await getUserByIdFromDb(userId);

    return res.json({
      success: true,
      message: 'Cập nhật thông tin hồ sơ cá nhân thành công!',
      user: formatSafeUser(updatedUser)
    });
  } catch (err) {
    console.error('Lỗi API /api/auth/profile:', err);
    return res.status(500).json({ success: false, message: 'Lỗi cập nhật hồ sơ.' });
  }
});

// ----------------------------------------------------------------------------
// 7. TOÀN BỘ HOẠT ĐỘNG CÁ NHÂN (GET /api/auth/activity)
// ----------------------------------------------------------------------------
router.get('/activity', authenticateToken, async (req, res) => {
  try {
    const { email, id } = req.user;
    const activity = await getUserActivityFromDb(email, id);

    return res.json({
      success: true,
      data: activity
    });
  } catch (err) {
    console.error('Lỗi API /api/auth/activity:', err);
    return res.status(500).json({ success: false, message: 'Lỗi tải hoạt động cá nhân: ' + err.message });
  }
});

// ----------------------------------------------------------------------------
// 8. TỦ SÁCH ĐỌC SAU (BOOKMARKS)
// ----------------------------------------------------------------------------
router.get('/bookmarks', authenticateToken, async (req, res) => {
  try {
    const { id, email } = req.user;
    const bookmarks = await getBookmarksFromDb(id, email);
    return res.json({ success: true, data: bookmarks });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/bookmarks', authenticateToken, async (req, res) => {
  try {
    const { id, email } = req.user;
    const { articleId, title, thumbnail, note } = req.body;
    if (!articleId) {
      return res.status(400).json({ success: false, message: 'Thiếu mã bài viết!' });
    }

    await insertBookmarkToDb({
      userId: id,
      email,
      articleId,
      tieuDe: title,
      thumbnail,
      ghiChu: note
    });

    return res.json({
      success: true,
      message: 'Đã lưu bài viết vào tủ sách cá nhân thành công!'
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/bookmarks/:articleId', authenticateToken, async (req, res) => {
  try {
    const { id, email } = req.user;
    const articleId = req.params.articleId;

    await deleteBookmarkFromDb(id, email, articleId);
    return res.json({
      success: true,
      message: 'Đã xóa bài viết khỏi tủ sách cá nhân!'
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
