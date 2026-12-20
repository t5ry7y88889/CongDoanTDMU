-- Migration 011: Clean official org leader data and replace AI-text banner image with real TDMU event photo.

-- 1. Correct academic degree for President TS. Lê Thị Kim Út
IF OBJECT_ID('dbo.MEMBERS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.MEMBERS
  SET HocHamHocVi = N'Tiến sĩ'
  WHERE Email = N'utltk@tdmu.edu.vn' OR HoVaTen LIKE N'%Lê Thị Kim Út%';

  -- 2. Move student project member record out of Standing Committee / public org tree
  UPDATE dbo.MEMBERS
  SET MaToChuc = NULL,
      TrangThai = 0
  WHERE Email = N'cb9701@tdmu.edu.vn' AND HoVaTen LIKE N'%Nguyễn Bình Dương%';
END;

-- 3. Replace legacy AI-text banner image (/images/banner.jpg) with real TDMU event photography
IF OBJECT_ID('dbo.BANNERS', 'U') IS NOT NULL
BEGIN
  UPDATE dbo.BANNERS
  SET HinhAnhUrl = N'/uploads/thumbs/art_3_cover.jpg',
      TieuDe = N'Tuyên dương điển hình tiên tiến trong học tập và làm theo tư tưởng, đạo đức, phong cách Hồ Chí Minh',
      PhuDe = N'Công đoàn Trường Đại học Thủ Dầu Một sơ kết 5 năm thực hiện Kết luận 01-KL/TW và vinh danh các tập thể, cá nhân tiêu biểu',
      DuongDanLienKet = N'/bai-viet?id=3'
  WHERE BannerId = 5;

  UPDATE dbo.BANNERS
  SET HinhAnhUrl = N'/uploads/thumbs/art_4_cover.jpg',
      DuongDanLienKet = N'/bai-viet?id=4'
  WHERE BannerId = 4 AND HinhAnhUrl LIKE N'%banner.jpg%';

  UPDATE dbo.BANNERS
  SET HinhAnhUrl = N'/uploads/thumbs/art_6_cover.jpg',
      DuongDanLienKet = N'/bai-viet?id=6'
  WHERE BannerId = 3 AND HinhAnhUrl LIKE N'%banner.jpg%';
END;
