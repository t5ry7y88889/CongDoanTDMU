/**
 * Dịch Vụ Gửi Email - Công Đoàn Trường ĐH Thủ Dầu Một
 * - Thông báo về Văn phòng khi có đoàn viên gửi góp ý mới
 * - Gửi email phản hồi chính thức tới đoàn viên khi Ban Thường vụ giải đáp
 */

const fs = require('fs');
const path = require('path');

let nodemailer = null;
try {
  nodemailer = require('nodemailer');
} catch {}

const OUTBOX_FILE = path.join(__dirname, '../data/email_outbox.json');

function ensureOutboxDir() {
  const dir = path.dirname(OUTBOX_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(OUTBOX_FILE)) fs.writeFileSync(OUTBOX_FILE, '[]', 'utf8');
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function logOutboxRecord({ recipientEmail, recipientName, subject, content, status }) {
  try {
    ensureOutboxDir();
    const outbox = JSON.parse(fs.readFileSync(OUTBOX_FILE, 'utf8') || '[]');
    outbox.unshift({
      id: Date.now(),
      recipientEmail,
      recipientName,
      subject,
      content,
      sentAt: new Date().toISOString(),
      status
    });
    fs.writeFileSync(OUTBOX_FILE, JSON.stringify(outbox.slice(0, 100), null, 2), 'utf8');
  } catch (errLog) {
    console.warn('Lỗi ghi Outbox email:', errLog.message);
  }
}

async function deliverEmail({ to, replyTo, recipientName, subject, textSummary, html }) {
  const smtpReady = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && nodemailer);
  let smtpError = null;

  if (smtpReady) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_SECURE === 'true',
        connectionTimeout: 6000,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });
      await transporter.sendMail({
        from: `"Công Đoàn ĐH Thủ Dầu Một" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
        to,
        ...(replyTo ? { replyTo } : {}),
        subject,
        html
      });
      logOutboxRecord({ recipientEmail: to, recipientName, subject, content: textSummary, status: 'sent_smtp' });
      return {
        success: true,
        mode: 'smtp_live',
        recipient: to,
        message: `Đã gửi email chính thức tới ${to}`
      };
    } catch (e) {
      smtpError = e.message;
      console.warn('[SMTP Live failed, falling back to outbox]:', e.message);
    }
  }

  logOutboxRecord({
    recipientEmail: to,
    recipientName,
    subject,
    content: textSummary,
    status: smtpError ? 'smtp_failed_logged' : 'outbox_only'
  });

  return {
    success: false,
    mode: 'outbox_only',
    recipient: to,
    error: smtpError || 'Chưa cấu hình đầy đủ SMTP_HOST / SMTP_USER / SMTP_PASS trong .env',
    message: smtpError
      ? `Không gửi được email qua SMTP (${smtpError}); bản sao đã lưu vào nhật ký nội bộ.`
      : 'Chưa cấu hình máy chủ SMTP trong .env nên email chưa được gửi đi (bản sao đã lưu vào nhật ký nội bộ).'
  };
}

/**
 * Thông báo cho Văn phòng Công đoàn khi có ý kiến góp ý mới từ /lien-he
 */
async function sendNewFeedbackAlertEmail(feedback) {
  const officeEmail = (process.env.OFFICE_NOTIFY_EMAIL || process.env.SMTP_USER || 'congdoan@tdmu.edu.vn').trim();
  const senderName = feedback?.sender_name || 'Đoàn viên TDMU';
  const senderUnit = feedback?.unit || 'Chưa ghi đơn vị';
  const senderEmail = (feedback?.email || '').trim();
  const senderPhone = (feedback?.phone || '').trim();
  const category = feedback?.category || 'Góp ý chung';
  const title = feedback?.title || 'Ý kiến góp ý mới';
  const content = feedback?.content || '';
  const code = feedback?.id ? `#FB-${feedback.id}` : 'Mới';
  const visibilityNote = feedback?.is_anonymous
    ? 'Ẩn danh công khai (hệ thống ghi nhận tài khoản nội bộ để theo dõi)'
    : 'Hiển thị tên đoàn viên';

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; border: 1px solid #E5EAF0; border-radius: 8px; overflow: hidden; background: #FFFFFF;">
      <div style="background: #0D3B6E; color: #FFFFFF; padding: 20px 24px;">
        <div style="font-size: 12px; color: #BFDBFE; font-weight: 600;">THÔNG BÁO HỘP THƯ GÓP Ý (${escapeHtml(code)})</div>
        <h2 style="margin: 6px 0 0 0; font-size: 18px; font-weight: 700;">Có ý kiến góp ý mới từ cổng Công đoàn TDMU</h2>
      </div>
      <div style="padding: 24px; color: #0F172A; line-height: 1.6; font-size: 14px;">
        <p style="margin: 0 0 12px 0;"><strong>Tài khoản gửi:</strong> ${escapeHtml(senderName)} (${escapeHtml(senderUnit)})</p>
        <p style="margin: 0 0 12px 0;"><strong>Chế độ công khai:</strong> ${escapeHtml(visibilityNote)}</p>
        <p style="margin: 0 0 12px 0;"><strong>Liên hệ:</strong> ${escapeHtml(senderEmail || 'Không có email')}${senderPhone ? ` · ${escapeHtml(senderPhone)}` : ''}</p>
        <p style="margin: 0 0 12px 0;"><strong>Lĩnh vực:</strong> ${escapeHtml(category)}</p>
        <div style="background: #F5F7FA; border-left: 3px solid #165699; padding: 12px 16px; margin: 16px 0;">
          <div style="font-weight: 700; color: #0D3B6E; margin-bottom: 6px;">${escapeHtml(title)}</div>
          <div style="white-space: pre-line; color: #334155;">${escapeHtml(content)}</div>
        </div>
        <p style="margin: 16px 0 0 0; font-size: 13px; color: #475569;">
          Cán bộ Ban Thường vụ đăng nhập mục <strong>/admin#feedback</strong> để xem và phản hồi chính thức cho đoàn viên.
        </p>
      </div>
    </div>
  `;

  return deliverEmail({
    to: officeEmail,
    replyTo: senderEmail && senderEmail.includes('@') ? senderEmail : undefined,
    recipientName: 'Văn phòng Công đoàn TDMU',
    subject: `[Góp ý ${code}] ${title}`,
    textSummary: `${senderName} (${senderUnit}): ${content}`,
    html
  });
}

/**
 * Gửi email phản hồi liên hệ tới đoàn viên
 */
async function sendFeedbackReplyEmail({ recipientEmail, recipientName, feedbackTitle, replyContent, responderName }) {
  const targetEmail = (recipientEmail || '').trim();
  if (!targetEmail || !targetEmail.includes('@')) {
    return {
      success: false,
      mode: 'invalid_recipient',
      recipient: '',
      message: 'Thiếu địa chỉ email người nhận hợp lệ.'
    };
  }
  const cleanName = recipientName || 'Quý Thầy/Cô, Đoàn viên';
  const cleanTitle = feedbackTitle || 'Ý kiến đóng góp Công đoàn';
  const cleanReply = replyContent || 'Ban Thường vụ đã tiếp nhận và xử lý ý kiến của Quý Thầy/Cô.';
  const cleanSigner = responderName || 'Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một';

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; border: 1px solid #E5EAF0; border-radius: 8px; overflow: hidden; background: #FFFFFF;">
      <div style="background: #0D3B6E; color: #FFFFFF; padding: 24px; text-align: center;">
        <h2 style="margin: 0 0 6px 0; font-size: 20px; font-weight: bold;">CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT</h2>
        <div style="font-size: 13px; color: #BFDBFE; font-weight: 600;">CỔNG THÔNG TIN &amp; HỘP THƯ GÓP Ý ĐOÀN VIÊN</div>
      </div>
      <div style="padding: 28px 24px; color: #0F172A; line-height: 1.6; font-size: 14.5px;">
        <p>Kính gửi: <strong>${escapeHtml(cleanName)}</strong>,</p>
        <p>Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một cảm ơn ý kiến đóng góp của Quý Thầy/Cô, Đoàn viên.</p>
        <div style="background: #F5F7FA; border: 1px solid #CBD5E1; padding: 12px 16px; margin: 18px 0; border-radius: 6px;">
          <div style="font-size: 12px; color: #475569; font-weight: 700; text-transform: uppercase;">Tiêu đề ý kiến:</div>
          <div style="font-weight: 700; color: #0D3B6E; font-size: 15px; margin-top: 4px;">${escapeHtml(cleanTitle)}</div>
        </div>
        <div style="background: #F5F7FA; border: 1px solid #CBD5E1; border-radius: 6px; padding: 16px; margin: 18px 0;">
          <div style="font-size: 12px; color: #0D3B6E; font-weight: 700; margin-bottom: 6px;">
            NỘI DUNG PHẢN HỒI CHÍNH THỨC:
          </div>
          <div style="white-space: pre-line; color: #0F172A; font-size: 14px; line-height: 1.65;">${escapeHtml(cleanReply)}</div>
        </div>
        <p style="margin-top: 20px;">Nếu Quý Thầy/Cô cần trao đổi thêm, vui lòng liên hệ Văn phòng Công đoàn qua email <a href="mailto:congdoan@tdmu.edu.vn" style="color: #165699;">congdoan@tdmu.edu.vn</a> hoặc điện thoại (0274) 3.815.184.</p>
        <div style="margin-top: 28px; border-top: 1px solid #E5EAF0; padding-top: 16px; text-align: right;">
          <div style="font-weight: 700; color: #0D3B6E;">TM. BAN THƯỜNG VỤ CÔNG ĐOÀN</div>
          <div style="font-size: 13px; color: #334155; font-weight: 600; margin-top: 2px;">${escapeHtml(cleanSigner)}</div>
          <div style="font-size: 13px; color: #64748B; margin-top: 2px;">Trường Đại học Thủ Dầu Một</div>
        </div>
      </div>
      <div style="background: #F1F5F9; padding: 12px; text-align: center; font-size: 12px; color: #64748B;">
        Email này được gửi tự động từ Cổng thông tin điện tử Công đoàn ĐH Thủ Dầu Một.
      </div>
    </div>
  `;

  return deliverEmail({
    to: targetEmail,
    recipientName: cleanName,
    subject: `[Công Đoàn TDMU] Phản hồi ý kiến: "${cleanTitle}"`,
    textSummary: cleanReply,
    html: htmlContent
  });
}

module.exports = {
  sendFeedbackReplyEmail,
  sendNewFeedbackAlertEmail
};
