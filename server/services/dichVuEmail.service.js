/**
 * Dịch Vụ Gửi Email Phản Hồi - Công Đoàn Trường ĐH Thủ Dầu Một
 * Gửi email tự động tới đoàn viên/người gửi liên hệ khi Ban Thường vụ phản hồi ý kiến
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

/**
 * Gửi email phản hồi liên hệ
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
  const cleanSigner = responderName || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một';

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 8px; overflow: hidden; background: #FFFFFF;">
      <div style="background: #002855; color: #FFFFFF; padding: 24px; text-align: center;">
        <h2 style="margin: 0 0 6px 0; font-size: 20px; font-weight: bold; letter-spacing: 0.5px;">CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT</h2>
        <div style="font-size: 13px; color: #FCD34D; font-weight: 600;">CỔNG THÔNG TIN &amp; HỘP THƯ GÓP Ý ĐOÀN VIÊN</div>
      </div>
      <div style="padding: 28px 24px; color: #1E293B; line-height: 1.6; font-size: 14.5px;">
        <p>Kính gửi: <strong>${cleanName}</strong>,</p>
        <p>Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một cảm ơn ý kiến đóng góp của Quý Thầy/Cô, Đoàn viên.</p>
        <div style="background: #F8FAFC; border: 1px solid #CBD5E1; padding: 12px 16px; margin: 18px 0; border-radius: 6px;">
          <div style="font-size: 12px; color: #475569; font-weight: 700; text-transform: uppercase;">Tiêu đề ý kiến:</div>
          <div style="font-weight: 700; color: #002855; font-size: 15px; margin-top: 4px;">${cleanTitle}</div>
        </div>
        <div style="background: #F7F8FA; border: 1px solid #CBD5E1; border-radius: 6px; padding: 16px; margin: 18px 0;">
          <div style="font-size: 12px; color: #002855; font-weight: 700; margin-bottom: 6px;">
            NỘI DUNG PHẢN HỒI CHÍNH THỨC:
          </div>
          <div style="white-space: pre-line; color: #0F172A; font-size: 14px; line-height: 1.65;">
            ${cleanReply}
          </div>
        </div>
        <p style="margin-top: 20px;">Nếu Quý Thầy/Cô cần trao đổi thêm, vui lòng liên hệ Văn phòng Công đoàn qua email <a href="mailto:congdoan@tdmu.edu.vn" style="color: #002855;">congdoan@tdmu.edu.vn</a> hoặc điện thoại (0274) 3.815.184.</p>
        <div style="margin-top: 28px; border-top: 1px solid #E2E8F0; padding-top: 16px; text-align: right;">
          <div style="font-weight: 700; color: #002855;">TM. BAN THƯỜNG VỤ CÔNG ĐOÀN</div>
          <div style="font-size: 13px; color: #334155; font-weight: 600; margin-top: 2px;">${cleanSigner}</div>
          <div style="font-size: 13px; color: #64748B; margin-top: 2px;">Trường Đại học Thủ Dầu Một</div>
        </div>
      </div>
      <div style="background: #F1F5F9; padding: 12px; text-align: center; font-size: 12px; color: #64748B;">
        Email này được gửi tự động từ Cổng thông tin điện tử Công đoàn ĐH Thủ Dầu Một. Vui lòng không trả lời trực tiếp email này.
      </div>
    </div>
  `;

  // Lưu lại vào Outbox log
  try {
    ensureOutboxDir();
    const outbox = JSON.parse(fs.readFileSync(OUTBOX_FILE, 'utf8') || '[]');
    const record = {
      id: Date.now(),
      recipientEmail,
      recipientName: cleanName,
      subject: `[Công Đoàn TDMU] Phản hồi ý kiến: "${cleanTitle}"`,
      content: cleanReply,
      sentAt: new Date().toISOString(),
      status: 'sent'
    };
    outbox.unshift(record);
    fs.writeFileSync(OUTBOX_FILE, JSON.stringify(outbox.slice(0, 100), null, 2), 'utf8');
  } catch (errLog) {
    console.warn('Lỗi ghi Outbox email:', errLog.message);
  }

  // Nếu cấu hình SMTP thực tế
  let smtpError = null;
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && nodemailer) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });
      await transporter.sendMail({
        from: `"Công Đoàn ĐH Thủ Dầu Một" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
        to: targetEmail,
        subject: `[Công Đoàn TDMU] Phản hồi ý kiến: "${cleanTitle}"`,
        html: htmlContent
      });
      return { success: true, mode: 'smtp_live', recipient: targetEmail, message: `Đã gửi email phản hồi chính thức tới ${recipientEmail}` };
    } catch (e) {
      smtpError = e.message;
      console.warn('[SMTP Live failed, falling back to outbox]:', e.message);
    }
  }

  return {
    success: false,
    mode: 'outbox_only',
    recipient: targetEmail,
    error: smtpError || 'Chưa cấu hình đầy đủ SMTP_HOST / SMTP_USER / SMTP_PASS trong .env',
    message: smtpError
      ? `Không gửi được email qua SMTP (${smtpError}); bản sao đã lưu vào nhật ký nội bộ.`
      : 'Chưa cấu hình máy chủ SMTP trong .env nên email chưa được gửi đi (bản sao đã lưu vào nhật ký nội bộ).'
  };
}

module.exports = {
  sendFeedbackReplyEmail
};
