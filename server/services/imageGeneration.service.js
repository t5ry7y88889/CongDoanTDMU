/**
 * ============================================================================
 * REAL PRODUCTION AI IMAGE GENERATION SERVICE (NO POLLINATIONS / NO FAKE CANVAS)
 * Provider fallback chain:
 *   1. Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell) — Primary (10k free neurons/day)
 *   2. Google Gemini Image (gemini-2.5-flash-image) — Secondary (when billed/available)
 *   3. fal.ai (fal-ai/flux/schnell) — Tertiary (when configured)
 * Persists real generated images into public/uploads/ai_generated/ + dbo.MEDIA_ASSETS.
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { GoogleGenAI: RawGoogleGenAI } = require('@google/genai');
const { GoogleGenAI, callGroqAPI } = require('./dichVuAI.service');
const { registerMediaAsset, computeSha256 } = require('./mediaAssets.service');
const { getValidGeminiKey, getValidGroqKey } = require('../utils/noiDungBaoChi.util');

const AI_GENERATED_DIR = path.resolve(__dirname, '../../public/uploads/ai_generated');

const ASPECT_RATIO_PRESETS = {
  '16:9': { width: 1024, height: 576, falSize: 'landscape_16_9', geminiRatio: '16:9' },
  '4:3': { width: 1024, height: 768, falSize: 'landscape_4_3', geminiRatio: '4:3' },
  '1:1': { width: 1024, height: 1024, falSize: 'square_hd', geminiRatio: '1:1' },
  '3:4': { width: 768, height: 1024, falSize: 'portrait_4_3', geminiRatio: '3:4' },
  '9:16': { width: 576, height: 1024, falSize: 'portrait_16_9', geminiRatio: '9:16' }
};

const STYLE_MODIFIERS = {
  photojournalism: 'editorial documentary photojournalism, realistic candid photography, Vietnamese university campus atmosphere, institutional royal blue and warm natural daylight, Canon EOS R5 35mm lens, crisp focus, high dynamic range, no text, no watermark, no garbled letters',
  ceremony: 'formal Vietnamese university auditorium event photography, bright clean architectural lighting, royal blue institutional accents, dignified academic atmosphere, realistic DSLR editorial shot, no text, no watermark, no logos',
  poster_art: 'clean modern editorial illustration, Vietnamese university institutional royal blue and soft gold palette, balanced minimalist composition, high resolution graphic art, no text, no letters, no watermark',
  sports_culture: 'dynamic natural-light photojournalism, outdoor university campus community event in Vietnam, energetic joyful atmosphere, realistic candid action photography, 85mm lens, no text, no watermark',
  welfare: 'warm humanitarian documentary photography, Vietnamese university community care and solidarity event, natural soft lighting, authentic human warmth, realistic editorial photography, no text, no watermark',
  editorial_photo: 'editorial documentary photojournalism, realistic candid photography, Vietnamese university campus atmosphere, institutional royal blue and warm natural daylight, Canon EOS R5 35mm lens, crisp focus, high dynamic range, no text, no watermark, no garbled letters',
  illustration: 'clean modern editorial illustration, Vietnamese university institutional royal blue and soft gold palette, balanced minimalist composition, high resolution graphic art, no text, no letters, no watermark',
  banner_graphic: 'clean modern institutional banner graphic art, wide balanced editorial layout, Vietnamese university royal blue and soft gold palette, crisp geometric depth, high resolution visual design, no text, no letters, no watermark',
  infographic_clean: 'clean minimalist editorial graphic illustration, structured geometric clarity, Vietnamese university institutional royal blue and soft gold palette, crisp flat vector-inspired art, no text, no numbers, no letters, no watermark'
};

function cleanCredential(val) {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return '';
  return trimmed;
}

/**
 * Doc thong tin khoa tao anh AI chi tu request overrides hoac process.env
 * (TUYET DOI khong doc secret tu dbo.SITE_SETTINGS cong khai)
 */
async function resolveImageProviderCredentials(overrides = {}) {
  const cloudflareAccountId = cleanCredential(overrides.cloudflareAccountId)
    || cleanCredential(process.env.CLOUDFLARE_ACCOUNT_ID);

  const cloudflareApiToken = cleanCredential(overrides.cloudflareApiToken)
    || cleanCredential(process.env.CLOUDFLARE_API_TOKEN);

  const geminiApiKey = getValidGeminiKey(overrides.geminiApiKey || overrides.apiKey || '');
  const groqApiKey = getValidGroqKey(overrides.groqApiKey || '');

  const falApiKey = cleanCredential(overrides.falApiKey)
    || cleanCredential(process.env.FAL_API_KEY)
    || cleanCredential(process.env.FAL_KEY);

  return {
    cloudflareAccountId,
    cloudflareApiToken,
    geminiApiKey,
    groqApiKey,
    falApiKey
  };
}

function detectImageFormat(buffer, fallbackMime = 'image/png') {
  if (Buffer.isBuffer(buffer) && buffer.length >= 12) {
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
      return { ext: 'png', mimeType: 'image/png' };
    }
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
      return { ext: 'jpg', mimeType: 'image/jpeg' };
    }
    if (buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP') {
      return { ext: 'webp', mimeType: 'image/webp' };
    }
  }
  const lower = String(fallbackMime || '').toLowerCase();
  if (lower.includes('jpeg') || lower.includes('jpg')) return { ext: 'jpg', mimeType: 'image/jpeg' };
  if (lower.includes('webp')) return { ext: 'webp', mimeType: 'image/webp' };
  return { ext: 'png', mimeType: 'image/png' };
}

function resolveAspectRatio(aspectRatio, width, height) {
  if (aspectRatio && ASPECT_RATIO_PRESETS[aspectRatio]) {
    return ASPECT_RATIO_PRESETS[aspectRatio];
  }
  if (width && height) {
    const ratio = Number(width) / Number(height);
    if (ratio >= 1.55) return ASPECT_RATIO_PRESETS['16:9'];
    if (ratio >= 1.15) return ASPECT_RATIO_PRESETS['4:3'];
    if (ratio <= 0.65) return ASPECT_RATIO_PRESETS['9:16'];
    if (ratio <= 0.85) return ASPECT_RATIO_PRESETS['3:4'];
    return ASPECT_RATIO_PRESETS['1:1'];
  }
  return ASPECT_RATIO_PRESETS['16:9'];
}

/**
 * Dich nhanh prompt tieng Viet sang prompt anh chup tieng Anh sach cho FLUX / Gemini Image
 */
async function translateToEnglishDiffusionPrompt(rawPrompt, { style = 'photojournalism', geminiApiKey = '', groqApiKey = '' } = {}) {
  const cleanRaw = String(rawPrompt || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const styleKey = STYLE_MODIFIERS[style] ? style : 'photojournalism';
  const styleSuffix = STYLE_MODIFIERS[styleKey];

  const hasVietnamese = /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i.test(cleanRaw);
  if (!hasVietnamese && cleanRaw.length >= 25) {
    return `${cleanRaw}, ${styleSuffix}`;
  }

  const translationInstruction = `Translate this Vietnamese image brief into ONE concise, vivid English photography prompt for FLUX / image diffusion (under 65 words).
Context: Thu Dau Mot University (TDMU) Trade Union in Vietnam — institutional royal blue accents, modern clean university campus/auditorium atmosphere.
CRITICAL: Do NOT include any text, signage, banners with words, or watermarks inside the scene so the image has zero garbled text.
Output ONLY the English prompt sentence, no quotes, no explanation.

Vietnamese brief: "${cleanRaw.slice(0, 400)}"`;

  if (geminiApiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const res = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: translationInstruction,
        config: { temperature: 0.3 }
      });
      const translated = (res?.text || '').trim().replace(/^["']|["']$/g, '').replace(/\s+/g, ' ');
      if (translated.length >= 15) {
        return `${translated}, ${styleSuffix}`;
      }
    } catch {}
  }

  if (groqApiKey) {
    try {
      const raw = await callGroqAPI(
        translationInstruction,
        'Output only one clean English image generation prompt without quotes or explanations.',
        groqApiKey,
        { requireJson: false, temperature: 0.3, maxTokens: 160 }
      );
      const translated = String(raw || '').trim().replace(/^["']|["']$/g, '').replace(/\s+/g, ' ');
      if (translated.length >= 15) {
        return `${translated}, ${styleSuffix}`;
      }
    } catch {}
  }

  // Deterministic fallback when no LLM translator is available
  return `Realistic editorial photograph depicting ${cleanRaw.slice(0, 220)} at a modern Vietnamese university campus, ${styleSuffix}`;
}

async function persistGeneratedImageBuffer(buffer, {
  prefix = 'flux',
  fallbackMime = 'image/png',
  originalPrompt = '',
  promptUsed = '',
  provider = '',
  uploadedBy = null
} = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 512) {
    throw new Error('Dữ liệu ảnh trả về rỗng hoặc không hợp lệ.');
  }

  if (!fs.existsSync(AI_GENERATED_DIR)) {
    fs.mkdirSync(AI_GENERATED_DIR, { recursive: true });
  }

  const { ext, mimeType } = detectImageFormat(buffer, fallbackMime);
  const rand = crypto.randomBytes(3).toString('hex');
  const fileName = `${prefix}_${Date.now()}_${rand}.${ext}`;
  const fullPath = path.join(AI_GENERATED_DIR, fileName);
  fs.writeFileSync(fullPath, buffer);

  const publicUrl = `/uploads/ai_generated/${fileName}`;
  const caption = `Ảnh minh họa AI (${provider}): ${String(originalPrompt || '').slice(0, 120)}`;
  const asset = await registerMediaAsset({
    storageProvider: 'local',
    fileName,
    objectKey: publicUrl,
    mimeType,
    sizeBytes: buffer.length,
    buffer,
    sha256Hash: computeSha256(buffer),
    altText: String(originalPrompt || 'Ảnh minh họa Công đoàn TDMU').slice(0, 250),
    aiCaption: `${caption} | Prompt: ${String(promptUsed || '').slice(0, 400)}`.slice(0, 980),
    uploadedBy
  }).catch(() => null);

  return {
    url: publicUrl,
    imageUrl: publicUrl,
    fileName,
    mimeType,
    sizeBytes: buffer.length,
    assetId: asset?.AssetId || null,
    caption
  };
}

/**
 * Provider 1: Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell)
 */
async function generateWithCloudflareFlux({ promptUsed, width, height, accountId, apiToken }) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      prompt: promptUsed,
      steps: 4,
      width,
      height
    }),
    signal: AbortSignal.timeout(45000)
  });

  const contentType = String(res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Cloudflare FLUX HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }

  if (contentType.startsWith('image/')) {
    const arrBuf = await res.arrayBuffer();
    return { buffer: Buffer.from(arrBuf), mimeType: contentType.split(';')[0] };
  }

  const data = await res.json();
  const base64Img = data?.result?.image || data?.image;
  if (!base64Img || typeof base64Img !== 'string') {
    const cfMsg = data?.errors?.[0]?.message || 'Không nhận được dữ liệu ảnh base64 từ Cloudflare Workers AI';
    throw new Error(cfMsg);
  }
  const cleanB64 = base64Img.replace(/^data:image\/\w+;base64,/, '');
  return { buffer: Buffer.from(cleanB64, 'base64'), mimeType: 'image/jpeg' };
}

/**
 * Provider 2: Google Gemini Image (gemini-2.5-flash-image)
 */
async function generateWithGeminiImage({ promptUsed, aspectRatio, apiKey }) {
  const ai = new RawGoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: promptUsed,
    config: {
      responseModalities: ['IMAGE'],
      imageConfig: aspectRatio ? { aspectRatio } : undefined
    }
  });

  const candidates = response?.candidates || [];
  for (const cand of candidates) {
    const parts = cand?.content?.parts || [];
    for (const part of parts) {
      if (part?.inlineData?.data) {
        return {
          buffer: Buffer.from(part.inlineData.data, 'base64'),
          mimeType: part.inlineData.mimeType || 'image/png'
        };
      }
    }
  }
  throw new Error('Gemini Image không trả về dữ liệu ảnh (inlineData trống).');
}

/**
 * Provider 3: fal.ai (fal-ai/flux/schnell)
 */
async function generateWithFalFlux({ promptUsed, falSize, apiKey }) {
  const res = await fetch('https://fal.run/fal-ai/flux/schnell', {
    method: 'POST',
    headers: {
      'Authorization': `Key ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      prompt: promptUsed,
      image_size: falSize || 'landscape_16_9',
      num_inference_steps: 4,
      num_images: 1,
      enable_safety_checker: true
    }),
    signal: AbortSignal.timeout(45000)
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`fal.ai HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }

  const data = await res.json();
  const imgUrl = data?.images?.[0]?.url;
  if (!imgUrl) {
    throw new Error('fal.ai không trả về URL ảnh.');
  }

  const imgRes = await fetch(imgUrl, { signal: AbortSignal.timeout(30000) });
  if (!imgRes.ok) {
    throw new Error(`Không tải được ảnh kết quả từ fal.ai (HTTP ${imgRes.status}).`);
  }
  const arrBuf = await imgRes.arrayBuffer();
  const mimeType = String(imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0];
  return { buffer: Buffer.from(arrBuf), mimeType };
}

/**
 * Ham tao anh AI thuc te (Cloudflare FLUX -> Gemini Image -> fal.ai)
 * Luu file that vao public/uploads/ai_generated/ + dbo.MEDIA_ASSETS
 * Tra loi trung thuc neu chua cau hinh khoa (TUYET DOI khong dung pollinations.ai)
 */
async function generateRealAiImage({
  prompt = '',
  style = 'photojournalism',
  aspectRatio = '16:9',
  width = null,
  height = null,
  cloudflareAccountId = '',
  cloudflareApiToken = '',
  geminiApiKey = '',
  groqApiKey = '',
  falApiKey = '',
  uploadedBy = null
} = {}) {
  const cleanPrompt = String(prompt || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleanPrompt || cleanPrompt.length < 3) {
    return {
      success: false,
      code: 'INVALID_PROMPT',
      error: 'Thiếu mô tả ảnh (prompt) để tạo ảnh minh họa.'
    };
  }

  const creds = await resolveImageProviderCredentials({
    cloudflareAccountId,
    cloudflareApiToken,
    geminiApiKey,
    groqApiKey,
    falApiKey
  });

  const hasCloudflare = Boolean(creds.cloudflareAccountId && creds.cloudflareApiToken);
  const hasGemini = Boolean(creds.geminiApiKey);
  const hasFal = Boolean(creds.falApiKey);

  if (!hasCloudflare && !hasGemini && !hasFal) {
    return {
      success: false,
      code: 'IMAGE_PROVIDER_NOT_CONFIGURED',
      error: 'Chưa cấu hình khóa tạo ảnh AI (Cloudflare Workers AI FLUX miễn phí hoặc Google/fal.ai). Vui lòng nhập Cloudflare Account ID & API Token trong Cài đặt AI.'
    };
  }

  const dims = resolveAspectRatio(aspectRatio, width, height);
  const promptUsed = await translateToEnglishDiffusionPrompt(cleanPrompt, {
    style,
    geminiApiKey: creds.geminiApiKey,
    groqApiKey: creds.groqApiKey
  });

  const providerErrors = [];

  // 1. Primary: Cloudflare Workers AI FLUX.1-schnell
  if (hasCloudflare) {
    try {
      const cfOut = await generateWithCloudflareFlux({
        promptUsed,
        width: dims.width,
        height: dims.height,
        accountId: creds.cloudflareAccountId,
        apiToken: creds.cloudflareApiToken
      });
      const saved = await persistGeneratedImageBuffer(cfOut.buffer, {
        prefix: 'flux',
        fallbackMime: cfOut.mimeType,
        originalPrompt: cleanPrompt,
        promptUsed,
        provider: 'cloudflare-flux-schnell',
        uploadedBy
      });
      return {
        success: true,
        provider: 'cloudflare-flux-schnell',
        ...saved,
        promptUsed,
        originalPrompt: cleanPrompt
      };
    } catch (err) {
      providerErrors.push(`Cloudflare FLUX: ${err.message}`);
    }
  }

  // 2. Secondary: Google Gemini Image (gemini-2.5-flash-image)
  if (hasGemini) {
    try {
      const gmOut = await generateWithGeminiImage({
        promptUsed,
        aspectRatio: dims.geminiRatio,
        apiKey: creds.geminiApiKey
      });
      const saved = await persistGeneratedImageBuffer(gmOut.buffer, {
        prefix: 'gemini',
        fallbackMime: gmOut.mimeType,
        originalPrompt: cleanPrompt,
        promptUsed,
        provider: 'gemini-2.5-flash-image',
        uploadedBy
      });
      return {
        success: true,
        provider: 'gemini-2.5-flash-image',
        ...saved,
        promptUsed,
        originalPrompt: cleanPrompt
      };
    } catch (err) {
      providerErrors.push(`Gemini Image: ${err.message}`);
    }
  }

  // 3. Tertiary: fal.ai FLUX.1-schnell
  if (hasFal) {
    try {
      const falOut = await generateWithFalFlux({
        promptUsed,
        falSize: dims.falSize,
        apiKey: creds.falApiKey
      });
      const saved = await persistGeneratedImageBuffer(falOut.buffer, {
        prefix: 'fal',
        fallbackMime: falOut.mimeType,
        originalPrompt: cleanPrompt,
        promptUsed,
        provider: 'fal-flux-schnell',
        uploadedBy
      });
      return {
        success: true,
        provider: 'fal-flux-schnell',
        ...saved,
        promptUsed,
        originalPrompt: cleanPrompt
      };
    } catch (err) {
      providerErrors.push(`fal.ai FLUX: ${err.message}`);
    }
  }

  const onlyGeminiFailedQuota = !hasCloudflare && !hasFal && providerErrors.some((e) => /429|RESOURCE_EXHAUSTED|quota|billing/i.test(e));
  return {
    success: false,
    code: onlyGeminiFailedQuota ? 'IMAGE_PROVIDER_NOT_CONFIGURED' : 'IMAGE_GENERATION_FAILED',
    error: onlyGeminiFailedQuota
      ? 'Google Gemini Image đã hết hạn mức/cần bật thanh toán và chưa cấu hình Cloudflare Workers AI FLUX miễn phí. Vui lòng nhập Cloudflare Account ID & API Token trong Cài đặt AI.'
      : `Không thể tạo ảnh AI từ các nhà cung cấp đã cấu hình (${providerErrors.join(' | ').slice(0, 300)}).`,
    providerErrors
  };
}

module.exports = {
  generateRealAiImage,
  resolveImageProviderCredentials,
  translateToEnglishDiffusionPrompt,
  ASPECT_RATIO_PRESETS,
  STYLE_MODIFIERS
};
