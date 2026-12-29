const GENRE_ALIASES = {
  tin_su_kien: 'tin_hoat_dong',
  guong_dien_hinh: 'chan_dung'
};

function normalizeGenreKey(rawGenre, fallback = 'tin_hoat_dong') {
  const trimmed = String(rawGenre || '').trim();
  if (!trimmed) return fallback;
  return GENRE_ALIASES[trimmed.toLowerCase()] || trimmed;
}

const GENRE_DEFINITIONS = {
  tin_hoat_dong: {
    name: 'Tin Hoạt Động & Sự Kiện Phong Trào',
    icon: 'fa-newspaper',
    badge: '5W1H & Thời sự',
    description: 'Chú trọng cấu trúc 5W1H (Ai, làm gì, ở đâu, khi nào, kết quả), tính thời sự, số liệu người tham gia và phát biểu chính thức.',
    insights: (fs) => [
      `Đoạn Sapo đã nêu bật được chủ thể "${fs.organizer || 'Công đoàn'}" và thời gian diễn ra sự kiện.`,
      'Các thẻ <h2> phân chia rõ rệt giữa phần ý nghĩa và các hoạt động trọng tâm.',
      'Gợi ý: Có thể trích dẫn thêm cảm nghĩ ngắn của đoàn viên tham dự để bài viết thêm sinh động.'
    ]
  },
  phong_su: {
    name: 'Phóng Sự - Ghi Chép Thực Tế',
    icon: 'fa-pen-nib',
    badge: 'Hiện trường & Chiều sâu',
    description: 'Tôn vinh góc nhìn hiện trường sống động, tiếng nói người lao động, không gò bó Sapo 5W1H công thức, chú trọng chiều sâu nhân văn.',
    insights: () => [
      'Bài viết thoát khỏi lối mòn hành chính, đã đưa được hơi thở đời sống lao động vào ngòi bút.',
      'Không bị trói buộc bởi công thức 5W1H cứng nhắc; đoạn mở bài có tính dẫn dắt và gợi mở cảm xúc tốt.',
      'Gợi ý: Khai thác sâu hơn một câu chuyện cụ thể của một đoàn viên tiêu biểu để tạo điểm nhấn lay động.'
    ]
  },
  xa_luan: {
    name: 'Xã Luận - Bình Luận - Góc Nhìn Công Đoàn',
    icon: 'fa-landmark',
    badge: 'Chính luận & Định hướng',
    description: 'Thể loại chính luận sắc sảo: Lập luận chặt chẽ, bảo vệ quyền lợi người lao động, định hướng tư tưởng. Không bắt buộc ảnh hiện trường.',
    insights: () => [
      'Hệ thống luận điểm rõ ràng, mang tính định hướng tư tưởng và khẳng định vai trò Công đoàn.',
      'Không áp dụng quy tắc ảnh hiện trường sự kiện (đặc thù thể loại chính luận thuần câu chữ và lập luận).',
      'Gợi ý: Củng cố thêm căn cứ từ Bộ luật Lao động hoặc Nghị quyết Đại hội Công đoàn để tăng sức nặng pháp lý.'
    ]
  },
  chan_dung: {
    name: 'Gương Sáng Đoàn Viên & Chân Dung Nhân Vật',
    icon: 'fa-user-tie',
    badge: 'Con người & Truyền cảm hứng',
    description: 'Khắc họa phẩm chất cá nhân, quá trình nỗ lực, cống hiến thầm lặng của đoàn viên, giảng viên. Cần cảm xúc, trích dẫn tâm tư và ảnh chân dung.',
    insights: () => [
      'Câu chuyện nhân vật gần gũi, tôn vinh được tinh thần tận tụy của người lao động TDMU.',
      'Lời thoại và phát biểu thể hiện được sự khiêm nhường nhưng đầy nhiệt huyết.',
      'Gợi ý: Bổ sung một khoảnh khắc vượt khó cụ thể trong chuyên môn hoặc đời sống để người đọc thêm thấu cảm.'
    ]
  },
  phong_van: {
    name: 'Phỏng Vấn Chuyên Sâu & Đối Thoại Q&A',
    icon: 'fa-microphone',
    badge: 'Đối thoại & Trực diện',
    description: 'Cấu trúc Hỏi & Đáp mạch lạc, câu hỏi trúng vấn đề đoàn viên quan tâm, câu trả lời chuẩn thẩm quyền và định hướng hành động rõ ràng.',
    insights: () => [
      'Cấu trúc phỏng vấn gãy gọn, dẫn nhập trực diện vào chủ đề nóng.',
      'Các câu hỏi được thiết kế theo trình tự từ bối cảnh thực tế đến giải pháp cụ thể.',
      'Gợi ý: Câu hỏi kết thúc nên mở ra thông điệp cam kết đồng hành lâu dài cùng đoàn viên.'
    ]
  },
  thong_bao: {
    name: 'Thông Báo - Hướng Dẫn Chính Sách & Phúc Lợi',
    icon: 'fa-bullhorn',
    badge: 'Pháp lý & Thủ tục',
    description: 'Văn bản phổ biến chính sách: Rõ ràng mốc thời hạn, quy trình các bước, quyền lợi cụ thể, biểu mẫu và đầu mối liên hệ hỗ trợ.',
    insights: () => [
      'Thông tin về chế độ và thời hạn được trình bày mạch lạc, dễ tra cứu.',
      'Đáp ứng chuẩn mực phổ biến chính sách, không màu mè hoa mỹ.',
      'Gợi ý: Đặt phần mốc thời hạn chót (Deadline) và thông tin liên hệ ở vị trí nổi bật nhất.'
    ]
  },
  anh_bao_chi: {
    name: 'Phóng Sự Ảnh - Visual Storytelling',
    icon: 'fa-camera-retro',
    badge: 'Thị giác & Khoảnh khắc',
    description: 'Kể chuyện bằng hình ảnh: Kết hợp nhịp nhàng toàn cảnh, trung cảnh và cận cảnh, chú thích ảnh chi tiết chuẩn NĐ 30, văn bản phụ trợ tinh gọn.',
    insights: () => [
      'Bộ ảnh đã thể hiện được chiều sâu của sự kiện qua nhiều góc máy phong phú.',
      'Khuôn ảnh được căn chuẩn theo tỷ lệ báo chí hiện đại, không bị méo mó.',
      'Gợi ý: Bổ sung thêm ảnh cận cảnh gương mặt hoặc nụ cười đoàn viên để tăng sức truyền cảm.'
    ]
  }
};

module.exports = {
  normalizeGenreKey,
  GENRE_DEFINITIONS
};
