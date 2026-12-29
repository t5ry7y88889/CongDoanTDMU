const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const MAX_MULTIPART_UPLOAD_BYTES = 60 * 1024 * 1024; // 60MB

function decodeMultipartFilename(dispositionHeader) {
  const starMatch = dispositionHeader.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;\r\n]+)/i);
  if (starMatch && starMatch[1]) {
    try {
      return decodeURIComponent(starMatch[1].trim().replace(/^"|"$/g, ''));
    } catch {
      return starMatch[1].trim().replace(/^"|"$/g, '');
    }
  }
  const plainMatch = dispositionHeader.match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\r\n]+)/i);
  const rawName = (plainMatch && (plainMatch[1] || plainMatch[2])) ? (plainMatch[1] || plainMatch[2]).trim() : '';
  if (!rawName) return '';
  // Recover UTF-8 bytes if header was decoded as latin1
  try {
    const asUtf8 = Buffer.from(rawName, 'latin1').toString('utf8');
    if (asUtf8 && !asUtf8.includes('\uFFFD') && asUtf8 !== rawName) {
      return asUtf8;
    }
  } catch {}
  return rawName;
}

/**
 * Streaming multipart/form-data middleware up to 60MB (temp file storage, JSON 413 on overflow).
 * Passes non-multipart requests through untouched so legacy Base64 JSON payloads remain 100% compatible.
 */
function parseMultipartDocumentUpload(req, res, next) {
  const contentType = String(req.headers['content-type'] || '');
  if (!/^multipart\/form-data\b/i.test(contentType)) {
    return next();
  }

  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : '';
  if (!boundary) {
    return res.status(400).json({ success: false, error: 'Thiếu boundary trong yêu cầu multipart/form-data.' });
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > MAX_MULTIPART_UPLOAD_BYTES + 2 * 1024 * 1024) {
    return res.status(413).json({
      success: false,
      error: 'Dung lượng tệp tải lên vượt quá giới hạn tối đa 60 MB.'
    });
  }

  const rawBodyTempPath = path.join(os.tmpdir(), `tdmu_mp_raw_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.tmp`);
  const writeStream = fs.createWriteStream(rawBodyTempPath);
  let totalBytes = 0;
  let aborted = false;

  const cleanupRaw = () => {
    try {
      if (fs.existsSync(rawBodyTempPath)) fs.unlinkSync(rawBodyTempPath);
    } catch {}
  };

  req.on('data', (chunk) => {
    if (aborted) return;
    totalBytes += chunk.length;
    if (totalBytes > MAX_MULTIPART_UPLOAD_BYTES + 2 * 1024 * 1024) {
      aborted = true;
      writeStream.destroy();
      cleanupRaw();
      if (!res.headersSent) {
        res.status(413).json({
          success: false,
          error: 'Dung lượng tệp tải lên vượt quá giới hạn tối đa 60 MB.'
        });
      }
      req.resume();
      return;
    }
    writeStream.write(chunk);
  });

  req.on('error', (err) => {
    if (aborted) return;
    aborted = true;
    writeStream.destroy();
    cleanupRaw();
    if (!res.headersSent) {
      res.status(400).json({ success: false, error: 'Lỗi truyền tải tệp: ' + err.message });
    }
  });

  req.on('end', () => {
    if (aborted) return;
    writeStream.end(() => {
      try {
        const rawBuf = fs.readFileSync(rawBodyTempPath);
        cleanupRaw();

        const delimiter = Buffer.from(`--${boundary}`);
        const fields = {};
        let uploadedFile = null;

        let pos = rawBuf.indexOf(delimiter);
        while (pos !== -1) {
          pos += delimiter.length;
          // Final boundary `--boundary--`
          if (rawBuf[pos] === 0x2d && rawBuf[pos + 1] === 0x2d) break;
          if (rawBuf[pos] === 0x0d && rawBuf[pos + 1] === 0x0a) pos += 2;

          const nextPos = rawBuf.indexOf(delimiter, pos);
          if (nextPos === -1) break;

          // Strip trailing CRLF before next delimiter
          let partEnd = nextPos;
          if (partEnd >= 2 && rawBuf[partEnd - 2] === 0x0d && rawBuf[partEnd - 1] === 0x0a) {
            partEnd -= 2;
          }

          const headerEnd = rawBuf.indexOf(Buffer.from('\r\n\r\n'), pos);
          if (headerEnd !== -1 && headerEnd < partEnd) {
            const headerStr = rawBuf.subarray(pos, headerEnd).toString('latin1');
            const bodyBuf = rawBuf.subarray(headerEnd + 4, partEnd);

            const dispMatch = headerStr.match(/content-disposition:\s*([^\r\n]+)/i);
            const dispLine = dispMatch ? dispMatch[1] : '';
            const nameMatch = dispLine.match(/\bname="([^"]+)"/i);
            const fieldName = nameMatch ? nameMatch[1] : '';
            const origFileName = decodeMultipartFilename(dispLine);

            if (origFileName && !uploadedFile) {
              if (bodyBuf.length > MAX_MULTIPART_UPLOAD_BYTES) {
                return res.status(413).json({
                  success: false,
                  error: 'Dung lượng tệp tải lên vượt quá giới hạn tối đa 60 MB.'
                });
              }
              const ctMatch = headerStr.match(/content-type:\s*([^\r\n]+)/i);
              const safeExt = path.extname(origFileName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
              const fileTempPath = path.join(os.tmpdir(), `tdmu_upload_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${safeExt}`);
              fs.writeFileSync(fileTempPath, bodyBuf);
              uploadedFile = {
                fieldName: fieldName || 'file',
                originalName: path.basename(origFileName),
                mimeType: ctMatch ? ctMatch[1].trim() : 'application/octet-stream',
                size: bodyBuf.length,
                tempPath: fileTempPath
              };
            } else if (fieldName) {
              fields[fieldName] = bodyBuf.toString('utf8');
            }
          }

          pos = nextPos;
        }

        req.body = { ...(req.body && typeof req.body === 'object' ? req.body : {}), ...fields };
        req.uploadedFile = uploadedFile;
        return next();
      } catch (parseErr) {
        cleanupRaw();
        if (!res.headersSent) {
          return res.status(400).json({ success: false, error: 'Không thể giải mã dữ liệu tải lên: ' + parseErr.message });
        }
      }
    });
  });
}

module.exports = {
  MAX_MULTIPART_UPLOAD_BYTES,
  decodeMultipartFilename,
  parseMultipartDocumentUpload
};
