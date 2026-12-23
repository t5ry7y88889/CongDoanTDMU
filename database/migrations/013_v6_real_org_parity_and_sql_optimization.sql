-- ============================================================================
-- Migration 013: V6.1 Real TDMU Org Parity, Local Cadre Avatars,
-- High-Impact FK/Covering Indexes & Fragmentation Rebuild
-- Idempotent & safe to re-run on TDMU_TradeUnion_DB
-- ============================================================================

-- 1. SCHEMA UPGRADES: dbo.MEMBERS & dbo.UNION_BRANCHES
IF OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
BEGIN
  IF COL_LENGTH('dbo.MEMBERS', 'AvatarUrl') IS NULL
    ALTER TABLE dbo.MEMBERS ADD AvatarUrl NVARCHAR(500) NULL;

  IF COL_LENGTH('dbo.MEMBERS', 'NhiemVuPhanCong') IS NULL
    ALTER TABLE dbo.MEMBERS ADD NhiemVuPhanCong NVARCHAR(1000) NULL;
END;
GO

IF OBJECT_ID('dbo.UNION_BRANCHES', 'U') IS NOT NULL
BEGIN
  IF COL_LENGTH('dbo.UNION_BRANCHES', 'LoaiTo') IS NULL
    ALTER TABLE dbo.UNION_BRANCHES ADD LoaiTo NVARCHAR(20) NOT NULL CONSTRAINT DF_UNION_BRANCHES_LoaiTo DEFAULT N'TCD';

  IF COL_LENGTH('dbo.UNION_BRANCHES', 'KhoiTrucThuoc') IS NULL
    ALTER TABLE dbo.UNION_BRANCHES ADD KhoiTrucThuoc NVARCHAR(200) NULL;

  IF COL_LENGTH('dbo.UNION_BRANCHES', 'DonViThanhPhan') IS NULL
    ALTER TABLE dbo.UNION_BRANCHES ADD DonViThanhPhan NVARCHAR(500) NULL;

  IF COL_LENGTH('dbo.UNION_BRANCHES', 'ToPho') IS NULL
    ALTER TABLE dbo.UNION_BRANCHES ADD ToPho NVARCHAR(200) NULL;

  IF COL_LENGTH('dbo.UNION_BRANCHES', 'BanChapHanhBoPhan') IS NULL
    ALTER TABLE dbo.UNION_BRANCHES ADD BanChapHanhBoPhan NVARCHAR(MAX) NULL;

  IF COL_LENGTH('dbo.UNION_BRANCHES', 'HinhAnh') IS NULL
    ALTER TABLE dbo.UNION_BRANCHES ADD HinhAnh NVARCHAR(500) NULL;
END;
GO

-- 2. SYNC REAL TDMU 2-TIER UNION BRANCHES (from congdoan.tdmu.edu.vn/bai-viet/cong-doan-bo-phan-va-to-cong-doan)
-- Preserves MaToCongDoan (1..16) & MaDinhDanh (TCD_01..TCD_16) so zero FKs break.
IF OBJECT_ID('dbo.UNION_BRANCHES', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ Công đoàn 1',
    KhoiTrucThuoc = N'Khối Phòng Ban Chức Năng 1',
    DonViThanhPhan = N'Phòng Đào tạo Đại học, Phòng Sau đại học & Khảo thí',
    ToTruong = N'Đ/c Nguyễn Thị Nhi',
    ToPho = NULL,
    SoDienThoai = '0918.370.363',
    EmailLienHe = 'tcd01@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_01.jpg'
  WHERE MaDinhDanh = 'TCD_01';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ Công đoàn 2',
    KhoiTrucThuoc = N'Khối Phòng Ban Chức Năng 2',
    DonViThanhPhan = N'Phòng Công tác Sinh viên, Truyền thông & Khởi nghiệp',
    ToTruong = N'Đ/c Huỳnh Thanh Thúy',
    ToPho = NULL,
    SoDienThoai = '0938.662.185',
    EmailLienHe = 'tcd02@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_02.jpg'
  WHERE MaDinhDanh = 'TCD_02';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ Công đoàn 3',
    KhoiTrucThuoc = N'Khối Phòng Ban Chức Năng 3',
    DonViThanhPhan = N'Phòng Tổ chức Cán bộ, Hành chính - Tổng hợp & Pháp chế',
    ToTruong = N'Đ/c Lê Thanh Tâm',
    ToPho = NULL,
    SoDienThoai = '0945.460.712',
    EmailLienHe = 'tcd03@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_03.jpg'
  WHERE MaDinhDanh = 'TCD_03';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ Công đoàn 4',
    KhoiTrucThuoc = N'Khối Cơ Sở Vật Chất',
    DonViThanhPhan = N'Phòng Quản trị Thiết bị, Dự án Đầu tư & Trạm Y tế',
    ToTruong = N'Đ/c Ngô Hương Hoa',
    ToPho = NULL,
    SoDienThoai = '0792.122.291',
    EmailLienHe = 'tcd04@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_04.jpg'
  WHERE MaDinhDanh = 'TCD_04';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ Công đoàn 5',
    KhoiTrucThuoc = N'Khối Tài Chính & Kế Hoạch',
    DonViThanhPhan = N'Phòng Kế hoạch Tài chính & Ban Quản lý Thu - Chi',
    ToTruong = N'Đ/c Nguyễn Thị Hương',
    ToPho = NULL,
    SoDienThoai = '0387.840.422',
    EmailLienHe = 'tcd05@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_05.jpg'
  WHERE MaDinhDanh = 'TCD_05';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'CĐBP Khoa Sư phạm',
    KhoiTrucThuoc = N'Công đoàn bộ phận Khoa Sư phạm',
    DonViThanhPhan = N'Khoa Sư phạm, Giáo dục Mầm non, Giáo dục Tiểu học',
    ToTruong = N'Đ/c Ngô Thị Kiều Oanh',
    ToPho = NULL,
    SoDienThoai = '0915.854.251',
    EmailLienHe = 'oanhntk@tdmu.edu.vn',
    LoaiTo = N'CĐBP',
    BanChapHanhBoPhan = N'[{"hoTen":"Ngô Thị Kiều Oanh","chucVu":"Chủ tịch","soDienThoai":"0915.854.251"},{"hoTen":"Nguyễn Thị Hồng","chucVu":"Ủy viên, Tổ trưởng tổ CĐ1","soDienThoai":"0942.552.211"},{"hoTen":"Nhâm Văn Sơn","chucVu":"Ủy viên, Tổ trưởng tổ CĐ2","soDienThoai":"0974.271.223"}]',
    HinhAnh = '/uploads/cadres/unit_06.jpg'
  WHERE MaDinhDanh = 'TCD_06';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'CĐBP Trường Kinh tế Tài chính',
    KhoiTrucThuoc = N'Công đoàn bộ phận Trường Kinh tế Tài chính',
    DonViThanhPhan = N'Khoa Quản trị Kinh doanh, Tài chính - Ngân hàng, Kế toán - Kiểm toán',
    ToTruong = N'Đ/c Hồ Thị Hà',
    ToPho = NULL,
    SoDienThoai = '0909.528.522',
    EmailLienHe = 'haht@tdmu.edu.vn',
    LoaiTo = N'CĐBP',
    BanChapHanhBoPhan = N'[{"hoTen":"Hồ Thị Hà","chucVu":"Chủ tịch, Tổ trưởng tổ KTTC3","soDienThoai":"0909.528.522"},{"hoTen":"Nguyễn Thị Hoàng Oanh","chucVu":"Ủy viên, Tổ trưởng tổ KTTC1","soDienThoai":"0946.705.959"},{"hoTen":"Nguyễn Thụy Bảo Khuyên","chucVu":"Ủy viên, Tổ trưởng tổ KTTC2","soDienThoai":"0919.100.003"}]',
    HinhAnh = '/uploads/cadres/unit_07.png'
  WHERE MaDinhDanh = 'TCD_07';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'CĐBP Trường Luật & QLPT',
    KhoiTrucThuoc = N'Công đoàn bộ phận Trường Luật và Quản lý phát triển',
    DonViThanhPhan = N'Khoa Luật, Quản lý Nhà nước, Quản trị Nhân lực',
    ToTruong = N'Đ/c Đỗ Mạnh Tuấn',
    ToPho = NULL,
    SoDienThoai = '0908.184.560',
    EmailLienHe = 'tuandm@tdmu.edu.vn',
    LoaiTo = N'CĐBP',
    BanChapHanhBoPhan = N'[{"hoTen":"Đỗ Mạnh Tuấn","chucVu":"Chủ tịch","soDienThoai":"0908.184.560"},{"hoTen":"Nguyễn Thị Thanh Thảo","chucVu":"Ủy viên, Tổ trưởng tổ CĐ1","soDienThoai":"0919.689.077"},{"hoTen":"Vũ Thị Hiền","chucVu":"Ủy viên, Tổ trưởng tổ CĐ2","soDienThoai":"0989.034.029"}]',
    HinhAnh = '/uploads/cadres/unit_08.jpg'
  WHERE MaDinhDanh = 'TCD_08';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ CĐ Viện Công nghệ số',
    KhoiTrucThuoc = N'Viện Đào tạo CNTT, Chuyển đổi số & Trí tuệ nhân tạo',
    DonViThanhPhan = N'Khoa Công nghệ Thông tin, Kỹ thuật Phần mềm, Hệ thống Thông tin',
    ToTruong = N'ThS. Hồ Ngọc Trung Kiên',
    ToPho = NULL,
    SoDienThoai = '0977.797.378',
    EmailLienHe = 'kienhnt@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_09.jpg'
  WHERE MaDinhDanh = 'TCD_09';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ CĐ Viện Đào tạo Ngoại ngữ',
    KhoiTrucThuoc = N'Viện Đào tạo Ngoại ngữ & Hợp tác Quốc tế',
    DonViThanhPhan = N'Ngành Ngôn ngữ Anh, Ngôn ngữ Hàn, Ngôn ngữ Trung, Ngôn ngữ Nhật',
    ToTruong = N'Đ/c Âu Minh Triết',
    ToPho = N'Nguyễn Thị Kiều Hương - 0942.970.484',
    SoDienThoai = '0918.875.507',
    EmailLienHe = 'trietam@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_10.jpg'
  WHERE MaDinhDanh = 'TCD_10';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ CĐ Viện Kỹ thuật Công nghệ',
    KhoiTrucThuoc = N'Viện Kỹ thuật Công nghệ & Cơ Điện tử',
    DonViThanhPhan = N'Ngành Công nghệ Kỹ thuật Điện - Điện tử, Kỹ thuật Cơ điện tử, Ô tô',
    ToTruong = N'Đ/c Trần Thị Thanh',
    ToPho = N'Mạch Thị Bích Ngọc - 0393.471.829',
    SoDienThoai = '0975.483.404',
    EmailLienHe = 'thanhtt@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_11.jpg'
  WHERE MaDinhDanh = 'TCD_11';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ CĐ Viện Đào tạo Kiến trúc',
    KhoiTrucThuoc = N'Viện Đào tạo Kiến trúc, Xây dựng & Giao thông',
    DonViThanhPhan = N'Ngành Kiến trúc, Kỹ thuật Xây dựng, Thiết kế Đồ họa, Mỹ thuật Ứng dụng',
    ToTruong = N'Đ/c Phú Thị Tuyết Nga',
    ToPho = NULL,
    SoDienThoai = '0913.788.800',
    EmailLienHe = 'ngaptt@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_12.jpg'
  WHERE MaDinhDanh = 'TCD_12';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ CĐ Khoa Kiến thức chung',
    KhoiTrucThuoc = N'Khoa Khoa học Cơ bản & Lý luận Chính trị',
    DonViThanhPhan = N'Bộ môn Lý luận Chính trị, Pháp luật đại cương, Toán - Lý - Hóa',
    ToTruong = N'Đ/c Biện Thị Ngọc Anh',
    ToPho = NULL,
    SoDienThoai = '0909.762.656',
    EmailLienHe = 'anhbtn@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_13.jpg'
  WHERE MaDinhDanh = 'TCD_13';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ CĐ Khoa CN Văn hóa - TT & DL',
    KhoiTrucThuoc = N'Khoa Công nghiệp Văn hóa, Thể thao & Du lịch',
    DonViThanhPhan = N'Ngành Quản trị Dịch vụ Du lịch & Lữ hành, Quản lý Văn hóa, Thể thao',
    ToTruong = N'Đ/c Nguyễn Thị Hương',
    ToPho = NULL,
    SoDienThoai = '0396.902.367',
    EmailLienHe = 'huongnt@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = '/uploads/cadres/unit_14.jpg'
  WHERE MaDinhDanh = 'TCD_14';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ CĐ Viện Đào tạo Y Dược',
    KhoiTrucThuoc = N'Viện Đào tạo Y Dược & Khoa học Sức khỏe',
    DonViThanhPhan = N'Ngành Y đa khoa, Dược học, Điều dưỡng & Kỹ thuật Xét nghiệm Y học',
    ToTruong = N'TS. Lưu Kim Lệ Hằng',
    ToPho = NULL,
    SoDienThoai = '0918.450.184',
    EmailLienHe = 'hanglkl@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = NULL
  WHERE MaDinhDanh = 'TCD_15';

  UPDATE dbo.UNION_BRANCHES SET
    TenToCongDoan = N'Tổ CĐ Trung tâm Học liệu & DV',
    KhoiTrucThuoc = N'Trung tâm Học liệu, CNTT & Dịch vụ Đào tạo',
    DonViThanhPhan = N'Thư viện số, Trung tâm Dữ liệu Server, Ban Quản trị Ký túc xá',
    ToTruong = N'Đ/c Bùi Văn Dũng',
    ToPho = NULL,
    SoDienThoai = '0979.184.221',
    EmailLienHe = 'dungbv@tdmu.edu.vn',
    LoaiTo = N'TCD',
    BanChapHanhBoPhan = NULL,
    HinhAnh = NULL
  WHERE MaDinhDanh = 'TCD_16';
END;
GO

-- 3. SYNC REAL CADRE LOCAL AVATARS, BOARD LINKAGE (MaToChuc) & DUTIES (dbo.MEMBERS + dbo.USERS)
IF OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_01_le_thi_kim_ut.jpg', MaToChuc = 1,
    NhiemVuPhanCong = N'Phụ trách chung công tác Công đoàn, trực tiếp chỉ đạo kế hoạch hoạt động, tài chính và quan hệ đối ngoại.'
  WHERE HoVaTen LIKE N'%Lê Thị Kim Út%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_02_nguyen_minh_danh.jpg', MaToChuc = 1,
    NhiemVuPhanCong = N'Chỉ đạo công tác kiểm tra giám sát, bảo vệ quyền và lợi ích hợp pháp chính đáng của người lao động.'
  WHERE HoVaTen LIKE N'%Nguyễn Minh Danh%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_03_phan_nguyen_quynh_anh.jpg', MaToChuc = 1,
    NhiemVuPhanCong = N'Chỉ đạo công tác Nữ công, phong trào thi đua và chăm lo đời sống vật chất tinh thần đoàn viên.'
  WHERE HoVaTen LIKE N'%Phan Nguyễn Quỳnh Anh%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_04_le_nguyen_xuan_lan.jpg', MaToChuc = 2,
    NhiemVuPhanCong = N'Tham gia Ban Chấp hành, phụ trách công tác tuyên giáo và phong trào học thuật.'
  WHERE HoVaTen LIKE N'%Lê Nguyễn Xuân Lan%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_05_phan_nguyen_hong_diem.jpg', MaToChuc = 2,
    NhiemVuPhanCong = N'Ủy viên Ban Chấp hành, phối hợp triển khai phong trào thi đua và hoạt động nữ công.'
  WHERE HoVaTen LIKE N'%Phan Nguyễn Hồng Diễm%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_06_vo_nguyen_doan_trinh.jpg', MaToChuc = 2,
    NhiemVuPhanCong = N'Ủy viên Ban Chấp hành, phụ trách chăm lo đời sống và hoạt động văn hóa tinh thần đoàn viên.'
  WHERE HoVaTen LIKE N'%Võ Nguyễn Đoan Trinh%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_07_nguyen_vo_thanh_long.jpg', MaToChuc = 2,
    NhiemVuPhanCong = N'Ủy viên Ban Chấp hành, phụ trách phong trào thể dục thể thao và hội thao cán bộ giảng viên.'
  WHERE HoVaTen LIKE N'%Nguyễn Võ Thành Long%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_08_tran_duc_hoan.jpg', MaToChuc = 2,
    NhiemVuPhanCong = N'Ủy viên Ban Chấp hành, phối hợp công tác tổ chức phong trào tại các tổ công đoàn trực thuộc.'
  WHERE HoVaTen LIKE N'%Trần Đức Hoàn%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_09_vo_quoc_luong.jpg', MaToChuc = 2,
    NhiemVuPhanCong = N'Ủy viên Ban Chấp hành, phụ trách truyền thông số và chuyển đổi số hoạt động công đoàn.'
  WHERE HoVaTen LIKE N'%Võ Quốc Lương%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_10_huynh_thanh_thuy.jpg', MaToChuc = 2,
    NhiemVuPhanCong = N'Ủy viên Ban Chấp hành, kiêm Tổ trưởng Tổ Công đoàn 2 phụ trách khối phòng ban.'
  WHERE HoVaTen LIKE N'%Huỳnh Thanh Thúy%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_11_phu_thi_tuyet_nga.jpg', MaToChuc = 2,
    NhiemVuPhanCong = N'Ủy viên Ban Chấp hành, kiêm Tổ trưởng Tổ CĐ Viện Đào tạo Kiến trúc, Xây dựng & Giao thông.'
  WHERE HoVaTen LIKE N'%Phú Thị Tuyết Nga%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_12_au_minh_triet.jpg', MaToChuc = 2,
    NhiemVuPhanCong = N'Ủy viên Ban Chấp hành, kiêm Tổ trưởng Tổ CĐ Viện Đào tạo Ngoại ngữ.'
  WHERE HoVaTen LIKE N'%Âu Minh Triết%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_13_nguyen_thi_thanh_thao.jpg', MaToChuc = 2,
    NhiemVuPhanCong = N'Ủy viên Ban Chấp hành, phụ trách công tác tài chính và kế toán Công đoàn cơ sở.'
  WHERE HoVaTen LIKE N'%Nguyễn Thị Thanh Thảo%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_14_nguyen_ngoc_hien.jpg', MaToChuc = 3,
    NhiemVuPhanCong = N'Ủy viên Ủy ban Kiểm tra, tham gia giám sát tài chính và chấp hành Điều lệ Công đoàn.'
  WHERE HoVaTen LIKE N'%Nguyễn Ngọc Hiền%';

  UPDATE dbo.MEMBERS SET AvatarUrl = '/uploads/cadres/cb_15_nguyen_van_truong.jpg', MaToChuc = 3,
    NhiemVuPhanCong = N'Ủy viên Ủy ban Kiểm tra, kiểm tra công tác giải quyết kiến nghị và chế độ chính sách.'
  WHERE HoVaTen LIKE N'%Nguyễn Văn Trường%';
END;

IF OBJECT_ID('dbo.USERS', 'U') IS NOT NULL AND OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
BEGIN
  UPDATE u
  SET u.AvatarUrl = m.AvatarUrl
  FROM dbo.USERS u
  JOIN dbo.MEMBERS m ON u.MaNhanSu = m.MaNhanSu
  WHERE m.AvatarUrl IS NOT NULL
    AND (u.AvatarUrl IS NULL OR u.AvatarUrl = '/images/default-avatar.svg' OR u.AvatarUrl LIKE '%congdoan.tdmu.edu.vn%');
END;
GO

-- 4. SYNC 6 OFFICIAL EXTERNAL LINKS & OFFICIAL HOTLINE IN SITE_SETTINGS
IF OBJECT_ID('dbo.EXTERNAL_LINKS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.EXTERNAL_LINKS
  SET TenLienKet = N'Đại học Thủ Dầu Một', DuongDanUrl = N'https://tdmu.edu.vn/', ThuTu = 1, IsActive = 1
  WHERE LinkId = 1;

  UPDATE dbo.EXTERNAL_LINKS
  SET TenLienKet = N'Đảng Bộ Đại học Thủ Dầu Một', DuongDanUrl = N'https://danguy.tdmu.edu.vn/', ThuTu = 2, IsActive = 1
  WHERE LinkId = 2;

  UPDATE dbo.EXTERNAL_LINKS
  SET TenLienKet = N'Tổng Liên đoàn Lao động Việt Nam', DuongDanUrl = N'https://www.congdoan.vn/', ThuTu = 3, IsActive = 1
  WHERE LinkId = 3;

  UPDATE dbo.EXTERNAL_LINKS
  SET TenLienKet = N'Liên đoàn Lao động tỉnh Bình Dương', DuongDanUrl = N'http://congdoanbinhduong.org.vn/', ThuTu = 4, IsActive = 1
  WHERE LinkId = 4;

  UPDATE dbo.EXTERNAL_LINKS
  SET TenLienKet = N'Trung tâm Học liệu ĐH Thủ Dầu Một', DuongDanUrl = N'https://lib.tdmu.edu.vn/', ThuTu = 5, IsActive = 1
  WHERE LinkId = 5;

  UPDATE dbo.EXTERNAL_LINKS
  SET TenLienKet = N'Phần mềm quản lý công đoàn viên', DuongDanUrl = N'http://doanvien.congdoan.vn/VTBWebProject', ThuTu = 6, IsActive = 1
  WHERE LinkId = 6;
END;

IF OBJECT_ID('dbo.SITE_SETTINGS', 'U') IS NOT NULL
BEGIN
  IF EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = 'hotline')
    UPDATE dbo.SITE_SETTINGS SET SettingValue = N'(0274) 3.815.184 / 0918.154.609', NgayCapNhat = SYSUTCDATETIME() WHERE SettingKey = 'hotline';
  ELSE
    INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue) VALUES ('hotline', N'(0274) 3.815.184 / 0918.154.609');
END;
GO

-- 5. HIGH-IMPACT NONCLUSTERED INDEXES FOR UNINDEXED FKs & HOT PORTAL QUERIES
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_USERS_MaNhanSu' AND object_id = OBJECT_ID('dbo.USERS'))
  CREATE NONCLUSTERED INDEX IX_USERS_MaNhanSu
  ON dbo.USERS (MaNhanSu) INCLUDE (HoTen, AvatarUrl, VaiTro)
  WHERE MaNhanSu IS NOT NULL;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ARTICLES_MaTacGia_Active' AND object_id = OBJECT_ID('dbo.ARTICLES'))
  CREATE NONCLUSTERED INDEX IX_ARTICLES_MaTacGia_Active
  ON dbo.ARTICLES (MaTacGia, NgayTao DESC) INCLUDE (TieuDe, TrangThai, LuotXem, HinhAnhDaiDien)
  WHERE DeletedAt IS NULL;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ARTICLES_Published_Feed' AND object_id = OBJECT_ID('dbo.ARTICLES'))
  CREATE NONCLUSTERED INDEX IX_ARTICLES_Published_Feed
  ON dbo.ARTICLES (TrangThai, NgayXuatBan DESC, ArticleId DESC)
  INCLUDE (TieuDe, Slug, CategoryId, MaTacGia, HinhAnhDaiDien, LuotXem, LuotThich, LuotVoTay, IsAiGenerated, NgayTao, NgayCapNhat)
  WHERE DeletedAt IS NULL;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MEMBERS_Active_Org' AND object_id = OBJECT_ID('dbo.MEMBERS'))
  CREATE NONCLUSTERED INDEX IX_MEMBERS_Active_Org
  ON dbo.MEMBERS (TrangThai, MaToChuc, MaToCongDoan) INCLUDE (MaCanBo, HoVaTen, ChucVuCongDoan, AvatarUrl);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_BOOKMARKS_ArticleId' AND object_id = OBJECT_ID('dbo.BOOKMARKS'))
  CREATE NONCLUSTERED INDEX IX_BOOKMARKS_ArticleId ON dbo.BOOKMARKS (ArticleId);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_BOOKMARKS_Email_Date' AND object_id = OBJECT_ID('dbo.BOOKMARKS'))
  CREATE NONCLUSTERED INDEX IX_BOOKMARKS_Email_Date ON dbo.BOOKMARKS (Email, NgayLuu DESC) INCLUDE (UserId, ArticleId);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_CreatedAt' AND object_id = OBJECT_ID('dbo.AUDIT_LOGS'))
  CREATE NONCLUSTERED INDEX IX_AUDIT_LOGS_CreatedAt
  ON dbo.AUDIT_LOGS (CreatedAt DESC) INCLUDE (EntityType, EntityId, Action, ActorUserId, ActorEmail);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_BANNERS_Active_Order' AND object_id = OBJECT_ID('dbo.BANNERS'))
  CREATE NONCLUSTERED INDEX IX_BANNERS_Active_Order ON dbo.BANNERS (IsActive, ThuTu, BannerId DESC);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_EXTERNAL_LINKS_Active_Order' AND object_id = OBJECT_ID('dbo.EXTERNAL_LINKS'))
  CREATE NONCLUSTERED INDEX IX_EXTERNAL_LINKS_Active_Order ON dbo.EXTERNAL_LINKS (IsActive, ThuTu, LinkId);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_QUICK_NOTICES_Active_Order' AND object_id = OBJECT_ID('dbo.QUICK_NOTICES'))
  CREATE NONCLUSTERED INDEX IX_QUICK_NOTICES_Active_Order ON dbo.QUICK_NOTICES (IsActive, ThuTu, NoticeId DESC);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_INBOX_FEEDBACK_Email' AND object_id = OBJECT_ID('dbo.INBOX_FEEDBACK'))
  CREATE NONCLUSTERED INDEX IX_INBOX_FEEDBACK_Email ON dbo.INBOX_FEEDBACK (Email, FeedbackId DESC);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MEDIA_ASSETS_Uploaded' AND object_id = OBJECT_ID('dbo.MEDIA_ASSETS'))
  CREATE NONCLUSTERED INDEX IX_MEDIA_ASSETS_Uploaded ON dbo.MEDIA_ASSETS (UploadedBy, CreatedAt DESC);
GO

-- 6. REBUILD FRAGMENTED INDEXES & REFRESH QUERY OPTIMIZER STATISTICS
ALTER INDEX ALL ON dbo.ARTICLES REBUILD;
ALTER INDEX ALL ON dbo.KNOWLEDGE_CHUNKS REBUILD;
ALTER INDEX ALL ON dbo.AUDIT_LOGS REBUILD;
ALTER INDEX ALL ON dbo.MEDIA_ASSETS REBUILD;
ALTER INDEX ALL ON dbo.MEMBERS REBUILD;
ALTER INDEX ALL ON dbo.UNION_BRANCHES REBUILD;
UPDATE STATISTICS dbo.ARTICLES WITH FULLSCAN;
UPDATE STATISTICS dbo.MEMBERS WITH FULLSCAN;
UPDATE STATISTICS dbo.UNION_BRANCHES WITH FULLSCAN;
UPDATE STATISTICS dbo.KNOWLEDGE_CHUNKS WITH FULLSCAN;
GO
