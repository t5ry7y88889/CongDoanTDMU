const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const dbFilePath = path.join(__dirname, 'database.json');

function buildBootstrapData() {
  const defaultPasswordHash = bcrypt.hashSync(process.env.SEED_DEFAULT_PASSWORD || 'Tdmu@2026', 10);
  const nowIso = new Date().toISOString();

  return {
    site_settings: {
      site_name: 'Cổng Thông Tin Công Đoàn Trường Đại học Thủ Dầu Một',
      short_name: 'Công đoàn TDMU',
      parent_org: 'Liên đoàn Lao động Thành phố Hồ Chí Minh',
      address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh',
      email: 'congdoan@tdmu.edu.vn',
      phone: '(0274) 3.815.184',
      website: 'https://congdoan.tdmu.edu.vn'
    },
    navigation_menus: [
      { id: 1, title: 'Trang chủ', url: '/', orderIndex: 1, isActive: true },
      { id: 2, title: 'Giới thiệu', url: '/gioi-thieu', orderIndex: 2, isActive: true },
      { id: 3, title: 'Cơ cấu tổ chức', url: '/co-cau-to-chuc', orderIndex: 3, isActive: true },
      { id: 4, title: 'Tin tức - Hoạt động', url: '/tin-tuc', orderIndex: 4, isActive: true },
      { id: 5, title: 'Chăm lo - Phúc lợi', url: '/phuc-loi', orderIndex: 5, isActive: true },
      { id: 6, title: 'Văn bản', url: '/van-ban', orderIndex: 6, isActive: true },
      { id: 7, title: 'Biểu mẫu', url: '/bieu-mau', orderIndex: 7, isActive: true },
      { id: 8, title: 'Góp ý - Liên hệ', url: '/lien-he', orderIndex: 8, isActive: true }
    ],
    roles: [
      { id: 1, name: 'admin', displayName: 'Quản Trị Viên (Admin)', description: 'Toàn quyền kiểm soát và quản lý hệ thống' },
      { id: 2, name: 'editor', displayName: 'Biên Tập Viên (Editor)', description: 'Biên tập, phê duyệt bài viết và đặt lịch xuất bản' },
      { id: 3, name: 'contributor', displayName: 'Cộng Tác Viên (Contributor)', description: 'Soạn thảo bài viết, sử dụng AI sáng tạo nội dung' },
      { id: 4, name: 'member', displayName: 'Đoàn Viên (Member)', description: 'Tra cứu văn bản, lưu bài viết và gửi góp ý' }
    ],
    users: [
      { id: 1, ho_ten: 'TS. Lê Thị Kim Út', name: 'TS. Lê Thị Kim Út', email: 'admin@tdmu.edu.vn', role: 'Admin', roleId: 1, password: defaultPasswordHash, department: 'Ban Thường Vụ Công Đoàn', is_active: 1 },
      { id: 2, ho_ten: 'Ban Truyền Thông Công Đoàn', name: 'Ban Truyền Thông Công Đoàn', email: 'editor@tdmu.edu.vn', role: 'Editor', roleId: 2, password: defaultPasswordHash, department: 'Ban Truyền Thông', is_active: 1 },
      { id: 3, ho_ten: 'Cán Bộ Công Đoàn Bộ Phận', name: 'Cán Bộ Công Đoàn Bộ Phận', email: 'contributor@tdmu.edu.vn', role: 'Contributor', roleId: 3, password: defaultPasswordHash, department: 'Công Đoàn Bộ Phận', is_active: 1 },
      { id: 4, ho_ten: 'Đoàn Viên Công Đoàn TDMU', name: 'Đoàn Viên Công Đoàn TDMU', email: 'doanvien@tdmu.edu.vn', role: 'Member', roleId: 4, password: defaultPasswordHash, department: 'Trường Đại học Thủ Dầu Một', is_active: 1 }
    ],
    categories: [
      { id: 1, name: 'Phong Trào & Hoạt Động', slug: 'phong-trao-hoat-dong', description: 'Hoạt động văn hóa, thể thao, phong trào thi đua' },
      { id: 2, name: 'Thông Báo Chỉ Đạo', slug: 'thong-bao-chi-dao', description: 'Văn bản, thông báo từ Ban Thường vụ Công đoàn' },
      { id: 3, name: 'Chăm Lo & Phúc Lợi', slug: 'cham-lo-phuc-loi', description: 'Chương trình phúc lợi, chăm lo đời sống đoàn viên' },
      { id: 4, name: 'Gương Điển Hình', slug: 'guong-dien-hinh', description: 'Tuyên dương tập thể, giảng viên và người lao động tiêu biểu' }
    ],
    organizations: [
      { id: 1, name: 'Ban Chấp hành Công đoàn Trường', code: 'BCH', order_index: 1 },
      { id: 2, name: 'Ủy ban Kiểm tra Công đoàn', code: 'UBKT', order_index: 2 },
      { id: 3, name: 'Ban Nữ công quần chúng', code: 'BNC', order_index: 3 }
    ],
    union_branches: [
      { id: 1, name: 'Tổ Công đoàn Viện Kỹ thuật - Công nghệ', leader: 'Ban Chấp hành Tổ CĐ', member_count: 68, email: 'congdoan@tdmu.edu.vn' },
      { id: 2, name: 'Tổ Công đoàn Khoa Kinh tế - Tài chính', leader: 'Ban Chấp hành Tổ CĐ', member_count: 54, email: 'congdoan@tdmu.edu.vn' }
    ],
    members: [
      { id: 1, full_name: 'TS. Lê Thị Kim Út', position: 'Chủ tịch Công đoàn Trường', board_id: 1, avatar: '/images/default-avatar.svg', email: 'congdoan@tdmu.edu.vn' }
    ],
    articles: [
      {
        id: 1,
        title: 'Công đoàn Trường Đại học Thủ Dầu Một đẩy mạnh chuyển đổi số công tác truyền thông đa kênh',
        slug: 'cong-doan-tdmu-chuyen-doi-so-truyen-thong-da-kenh',
        categoryId: 2,
        categoryName: 'Thông Báo Chỉ Đạo',
        summary: 'Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một triển khai nền tảng Cổng thông tin tích hợp Phòng biên tập AI đa kênh phục vụ đoàn viên và người lao động.',
        content: '<p>Nhằm nâng cao chất lượng thông tin và rút ngắn thời gian biên tập cho đội ngũ cán bộ công đoàn kiêm nhiệm, Công đoàn Trường Đại học Thủ Dầu Một triển khai Cổng thông tin điện tử thế hệ mới tích hợp Phòng biên tập truyền thông đa kênh (Website, Fanpage Facebook và Zalo).</p>',
        image: '/images/banner.jpg',
        author: 'Ban Thường Vụ Công Đoàn TDMU',
        authorId: 1,
        status: 'published',
        statusName: 'Đã Xuất Bản',
        viewsCount: 120,
        likesCount: 18,
        sharesCount: 5,
        createdAt: nowIso,
        publishedAt: nowIso
      }
    ],
    documents: [],
    templates: [],
    welfare_programs: [],
    banners: [],
    quick_notices: [],
    external_links: [],
    inbox_feedback: [],
    comments: [],
    bookmarks: [],
    article_reactions: {},
    media_analytics_monthly: [],
    scheduledPosts: [],
    audits: []
  };
}

let _cachedDb = null;
let _cachedMtimeMs = -1;

function normalizeDbAliases(data) {
  data.organizations = data.organizations || data.to_chuc || [];
  data.union_branches = data.union_branches || data.to_cong_doan || [];
  data.members = data.members || data.nhan_su || [];
  data.welfare_programs = data.welfare_programs || data.phuc_loi || [];
  return data;
}

function initDB() {
  if (!fs.existsSync(dbFilePath)) {
    saveDB(buildBootstrapData());
  }
}

function loadDB() {
  initDB();
  try {
    const stat = fs.statSync(dbFilePath);
    if (_cachedDb && stat.mtimeMs === _cachedMtimeMs) {
      return _cachedDb;
    }
    const raw = fs.readFileSync(dbFilePath, 'utf8');
    const data = normalizeDbAliases(JSON.parse(raw));
    _cachedDb = data;
    _cachedMtimeMs = stat.mtimeMs;
    return data;
  } catch {
    return buildBootstrapData();
  }
}

function saveDB(data) {
  normalizeDbAliases(data);
  const tmpPath = `${dbFilePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, dbFilePath);
    _cachedDb = data;
    try {
      _cachedMtimeMs = fs.statSync(dbFilePath).mtimeMs;
    } catch {
      _cachedMtimeMs = Date.now();
    }
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore temp file cleanup error
    }
    throw err;
  }
}

module.exports = { loadDB, saveDB, buildBootstrapData };
