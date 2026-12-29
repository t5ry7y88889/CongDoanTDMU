export const GENRE_OPTIONS = [
  { value: 'tin_hoat_dong', label: 'Tin hoạt động & Sự kiện' },
  { value: 'phong_su', label: 'Phóng sự & Ghi chép thực tế' },
  { value: 'thong_bao', label: 'Thông báo & Triển khai kế hoạch' },
  { value: 'chan_dung', label: 'Gương sáng & Chân dung đoàn viên' }
];

export const ASPECT_RATIO_OPTIONS = [
  { value: '16:9', label: '16:9 (Ngang báo chí)' },
  { value: '4:3', label: '4:3 (Ảnh tư liệu)' },
  { value: '1:1', label: '1:1 (Vuông đa kênh)' },
  { value: '3:4', label: '3:4 (Dọc poster)' }
];

export const FLUX_STYLE_OPTIONS = [
  { value: 'photojournalism', label: 'Ảnh báo chí hiện thực' },
  { value: 'ceremony', label: 'Hội nghị & Lễ trang trọng' },
  { value: 'poster_art', label: 'Minh họa biên tập TDMU' },
  { value: 'sports_culture', label: 'Hội thao & Văn nghệ' },
  { value: 'welfare', label: 'Chăm lo & Thiện nguyện' }
];

export function normalizeGenreValue(genre) {
  if (genre === 'tin_su_kien') return 'tin_hoat_dong';
  if (genre === 'guong_dien_hinh') return 'chan_dung';
  return GENRE_OPTIONS.some((o) => o.value === genre) ? genre : 'tin_hoat_dong';
}

export function getGenreLabel(genre) {
  const normalized = normalizeGenreValue(genre);
  return GENRE_OPTIONS.find((o) => o.value === normalized)?.label || 'Tin hoạt động & Sự kiện';
}

export function formatLeadersToText(leaders) {
  if (Array.isArray(leaders)) return leaders.filter(Boolean).join(', ');
  return typeof leaders === 'string' ? leaders : '';
}

export function normalizeTimeline(list) {
  if (!Array.isArray(list)) return [];
  return list.map((item, idx) => ({
    id: item?.id || `tl_${idx + 1}`,
    time: item?.time || '',
    phase: item?.phase || '',
    detail: item?.detail || '',
    photoUrls: Array.isArray(item?.photoUrls) ? item.photoUrls : []
  }));
}
