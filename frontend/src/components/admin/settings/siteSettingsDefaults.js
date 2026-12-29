export const DEFAULT_SITE_SETTINGS = {
  siteName: 'Công đoàn Trường Đại học Thủ Dầu Một',
  brandSub: 'Thu Dau Mot University Trade Union',
  tenure: 'Nhiệm kỳ 2023 - 2028',
  hotline: '(0274) 3.815.184',
  email: 'congdoan@tdmu.edu.vn',
  officeEmail: 'vpcongdoan@tdmu.edu.vn',
  address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh',
  slogan: 'Đổi mới - Dân chủ - Đoàn kết - Phát triển vì quyền lợi đoàn viên',
  footerNote: 'Cổng thông tin điện tử Công đoàn cơ sở Trường Đại học Thủ Dầu Một',
  showHomeBanner: 'true',
  logoUnion: '/images/logo_cong_doan.png',
  logoUniversity: '/images/tdmu_mark.png'
};

export const DEFAULT_ABOUT_PAGE = {
  heading: 'Quá trình hình thành và phát triển',
  photoUrl: '/uploads/cadres/gioi-thieu-dai-hoi.jpg',
  photoCaption: 'Đại hội Công đoàn cơ sở Trường Đại học Thủ Dầu Một',
  facts: [
    { value: '24/06/2009', label: 'Ngày thành lập' },
    { value: '700+', label: 'Công đoàn viên' },
    { value: '13 BCH · 3 UBKT', label: 'Cơ cấu lãnh đạo' },
    { value: '3 CĐBP & Tổ CĐ', label: 'Mạng lưới trực thuộc' }
  ],
  introParagraph:
    'Công đoàn cơ sở Trường Đại học Thủ Dầu Một tiền thân là Công đoàn Trường Cao đẳng Sư phạm tỉnh Bình Dương, chính thức được thành lập vào ngày 24/06/2009 cùng dấu mốc thành lập Trường Đại học Thủ Dầu Một (giai đoạn trước năm 2025 trực thuộc Liên đoàn Lao động tỉnh Bình Dương). Công đoàn Trường là tổ chức chính trị - xã hội của cán bộ, giảng viên, nhân viên và người lao động nhà trường, hoạt động dưới sự lãnh đạo của Đảng ủy Trường và sự chỉ đạo trực tiếp của Liên đoàn Lao động TP. Hồ Chí Minh.',
  scaleParagraph:
    'Trải qua quá trình xây dựng và trưởng thành, Công đoàn cơ sở Trường Đại học Thủ Dầu Một hiện quy tụ hơn 700 công đoàn viên là giảng viên, viên chức và người lao động. Bộ máy tổ chức gồm Ban Chấp hành 13 thành viên (1 Chủ tịch, 2 Phó Chủ tịch, 10 Ủy viên), Ủy ban Kiểm tra 3 thành viên, cùng 3 Công đoàn bộ phận và hệ thống các Tổ Công đoàn trực thuộc tại các khoa, viện, trung tâm và phòng ban chức năng.',
  missionParagraph:
    'Đại diện, chăm lo và bảo vệ quyền, lợi ích hợp pháp, chính đáng của đoàn viên và người lao động; tham gia quản lý, kiểm tra, giám sát hoạt động tại cơ sở; tuyên truyền, vận động cán bộ, viên chức học tập nâng cao trình độ chuyên môn, kỹ năng nghề nghiệp, chấp hành pháp luật, đồng hành xây dựng Trường Đại học Thủ Dầu Một phát triển bền vững.',
  highlights: [
    'Hoạt động dưới sự lãnh đạo của Đảng ủy Trường và chỉ đạo của Liên đoàn Lao động TP. Hồ Chí Minh (trước năm 2025 trực thuộc Liên đoàn Lao động tỉnh Bình Dương).',
    'Công đoàn cơ sở hoàn thành xuất sắc nhiệm vụ năm học 2022 - 2023 theo Quyết định số 16 ngày 25/10/2023.',
    'Hệ thống 3 Công đoàn bộ phận và 13 Tổ Công đoàn trực thuộc phối hợp chăm lo thiết thực đời sống vật chất, tinh thần cho hơn 700 công đoàn viên toàn trường.'
  ],
  mottoLabel: 'Phương châm hành động nhiệm kỳ 2023 - 2028',
  mottoQuote: 'Đổi mới - Dân chủ - Đoàn kết - Phát triển',
  mottoSub:
    'Vì quyền lợi hợp pháp, chính đáng của đoàn viên và người lao động Trường Đại học Thủ Dầu Một.'
};

export function parseAboutPageJson(raw) {
  let parsed = null;
  if (raw && typeof raw === 'object') {
    parsed = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ...DEFAULT_ABOUT_PAGE,
      facts: DEFAULT_ABOUT_PAGE.facts.map((f) => ({ ...f })),
      highlights: [...DEFAULT_ABOUT_PAGE.highlights]
    };
  }

  const rawFacts = Array.isArray(parsed.facts) ? parsed.facts : [];
  const normalizedFacts = DEFAULT_ABOUT_PAGE.facts.map((fallback, idx) => {
    const item = rawFacts[idx];
    if (!item || typeof item !== 'object') return { ...fallback };
    return {
      value: String(item.value ?? item.val ?? fallback.value),
      label: String(item.label ?? item.key ?? fallback.label)
    };
  });

  const normalizedHighlights = Array.isArray(parsed.highlights)
    ? parsed.highlights.map((item) => String(item ?? ''))
    : [...DEFAULT_ABOUT_PAGE.highlights];

  return {
    heading: String(parsed.heading ?? DEFAULT_ABOUT_PAGE.heading),
    photoUrl: String(parsed.photoUrl ?? DEFAULT_ABOUT_PAGE.photoUrl),
    photoCaption: String(parsed.photoCaption ?? DEFAULT_ABOUT_PAGE.photoCaption),
    facts: normalizedFacts,
    introParagraph: String(parsed.introParagraph ?? DEFAULT_ABOUT_PAGE.introParagraph),
    scaleParagraph: String(parsed.scaleParagraph ?? DEFAULT_ABOUT_PAGE.scaleParagraph),
    missionParagraph: String(parsed.missionParagraph ?? DEFAULT_ABOUT_PAGE.missionParagraph),
    highlights: normalizedHighlights,
    mottoLabel: String(parsed.mottoLabel ?? DEFAULT_ABOUT_PAGE.mottoLabel),
    mottoQuote: String(parsed.mottoQuote ?? DEFAULT_ABOUT_PAGE.mottoQuote),
    mottoSub: String(parsed.mottoSub ?? DEFAULT_ABOUT_PAGE.mottoSub)
  };
}
