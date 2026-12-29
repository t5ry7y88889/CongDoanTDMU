/**
 * Fact-verification orchestrator:
 *   - verifyArticleFacts: runs deterministic rules, Vietnamese AI-slop scan,
 *     optional Hybrid-RAG LLM audit & merge, and trustScore/verdict calculation.
 *   - auditPassageFactCheck: deep 5-level audit for a single passage ("cho nay co sao khong?").
 */
'use strict';

const {
  getOfficialGroundTruthSnapshot,
  searchKnowledgeBase,
  normalizeVietnamese,
  stripHtmlToPlain
} = require('../knowledgeBase.service');
const {
  FACT_RUBRIC_LEVELS,
  FACT_VERDICT_LEVELS,
  buildPassageAuditPrompt,
  scanVietnameseSlop
} = require('../vietnameseEditorialRules');
const { GoogleGenAI, callGroqAPI, extractJsonFromText } = require('../dichVuAI.service');
const { getValidGeminiKey, getValidGroqKey } = require('../../utils/noiDungBaoChi.util');
const { extractCorePersonName } = require('./textMatchers');
const {
  buildKnownDirectoryNames,
  runLeaderAndUnitRules,
  runOfficialInfoAndNumberRules
} = require('./deterministicRules');
const {
  mapStatusToRubric,
  extractFindingSemanticAnchors,
  isOverlappingFinding,
  createFindingsCollector,
  scoreAndSummarizeFindings
} = require('./dedupAndScoring');

async function verifyArticleFacts({
  title = '',
  sapo = '',
  bodyHtml = '',
  attachedFiles = [],
  sourceText = '',
  apiKey = '',
  groqApiKey = '',
  useLlm = true
} = {}) {
  const snap = await getOfficialGroundTruthSnapshot();
  const fullPlain = [title, sapo, stripHtmlToPlain(bodyHtml)].filter(Boolean).join('\n');

  const combinedSource = [
    sourceText || '',
    ...(Array.isArray(attachedFiles) ? attachedFiles.map((f) => `[Tệp: ${f.name || 'Tài liệu'}]\n${f.markdown || f.rawText || f.text || ''}`) : [])
  ].filter(Boolean).join('\n\n');
  const sourceNorm = normalizeVietnamese(combinedSource);
  const hasSourceDossier = sourceNorm.length > 20;

  const knownDirectoryNamesNorm = buildKnownDirectoryNames(snap);
  const { findings, pushFinding } = createFindingsCollector(knownDirectoryNamesNorm);

  runLeaderAndUnitRules({
    snap,
    fullPlain,
    knownDirectoryNamesNorm,
    hasSourceDossier,
    sourceNorm,
    pushFinding
  });

  const allOfficialDocsCount = runOfficialInfoAndNumberRules({
    snap,
    fullPlain,
    combinedSource,
    hasSourceDossier,
    sourceNorm,
    pushFinding
  });

  // =========================================================================
  // 5. QUET AI-SLOP & KY LUAT BAO CHI TIENG VIET (DETERMINISTIC)
  // =========================================================================
  const slopReport = scanVietnameseSlop(bodyHtml || fullPlain, { title, sapo });

  // =========================================================================
  // 6. TANG 2: OPTIONAL LLM SEMANTIC FACT-CHECK CO TRICH DAN HYBRID RAG
  // =========================================================================
  let llmUsed = false;
  const activeGemini = getValidGeminiKey(apiKey);
  const activeGroq = getValidGroqKey(groqApiKey);

  if (useLlm && fullPlain.length >= 80 && (activeGemini || activeGroq)) {
    try {
      const ragSearch = await searchKnowledgeBase(`${title} ${sapo}`.trim() || fullPlain.slice(0, 300), {
        topK: 5,
        apiKey: activeGemini
      });
      const ragContext = (ragSearch.results || [])
        .map((r, i) => `[RAG-${i + 1}] ${r.citation} (Hiệu lực: ${r.effectiveStatus}): ${r.snippet}`)
        .join('\n');

      const prompt = `Bạn là Kiểm duyệt viên Sự thật (Fact-Checker) của Công đoàn Trường ĐH Thủ Dầu Một.
Hãy đối chiếu BÀI VIẾT dưới đây với NGUỒN CHÂN LÝ (CSDL TDMU + Tài liệu sự kiện).
Phân loại mỗi phát hiện quan trọng (tối đa 5 điểm) theo 5 mức: KHOP_NGUON | TU_SUY | GAN_NGUYEN_NHAN | KHONG_CO_TRONG_NGUON | TRAI_NGUON.
KHÔNG bịa thêm lỗi nếu bài viết đúng; chú ý phát hiện các câu tự gán nguyên nhân ("vì/do/nhờ") hoặc tự suy số liệu.

[BÀI VIẾT CẦN KIỂM CHỨNG]:
Tiêu đề: ${title}
Sapo: ${sapo}
Nội dung: ${fullPlain.slice(0, 4500)}

[NGUỒN CSDL TDMU (HYBRID RAG)]:
${ragContext || '(Chưa có nguồn RAG khớp trực tiếp)'}

[HỒ SƠ SỰ KIỆN ĐÍNH KÈM]:
${combinedSource ? combinedSource.slice(0, 3500) : '(Không có tài liệu đính kèm)'}

Trả về DUY NHẤT JSON hợp lệ dạng:
{
  "findings": [
    {
      "status": "VERIFIED | UNSUPPORTED | CONTRADICTED | OUTDATED",
      "rubricLevel": "KHOP_NGUON | TU_SUY | GAN_NGUYEN_NHAN | KHONG_CO_TRONG_NGUON | TRAI_NGUON",
      "category": "Chủ đề ngắn",
      "claim": "Phát biểu cụ thể trong bài viết",
      "evidence": "Giải thích đối chiếu rõ ràng",
      "sourceRef": "Tên nguồn trích dẫn",
      "suggestedFix": null
    }
  ]
}`;

      let rawText = '';
      if (activeGemini) {
        const ai = new GoogleGenAI({ apiKey: activeGemini });
        const resp = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: { responseMimeType: 'application/json', temperature: 0.1 }
        });
        rawText = resp?.text || '';
      } else if (activeGroq) {
        rawText = await callGroqAPI(prompt, 'Trả về JSON kiểm chứng sự thật chuẩn xác.', activeGroq, {
          requireJson: true,
          temperature: 0.1,
          maxTokens: 1200
        });
      }

      const parsed = extractJsonFromText(rawText);
      if (parsed && Array.isArray(parsed.findings)) {
        llmUsed = true;
        for (const f of parsed.findings.slice(0, 5)) {
          if (!f?.claim || !['VERIFIED', 'UNSUPPORTED', 'CONTRADICTED', 'OUTDATED'].includes(f.status)) continue;
          pushFinding({
            status: f.status,
            rubricLevel: FACT_RUBRIC_LEVELS[f.rubricLevel] ? f.rubricLevel : mapStatusToRubric(f.status),
            category: f.category || 'Đối chiếu ngữ nghĩa',
            claim: String(f.claim).slice(0, 220),
            evidence: String(f.evidence || '').slice(0, 320),
            sourceRef: String(f.sourceRef || 'Đối chiếu AI + RAG'),
            suggestedFix: f.suggestedFix && f.suggestedFix.findText && f.suggestedFix.replaceWith
              ? { findText: String(f.suggestedFix.findText), replaceWith: String(f.suggestedFix.replaceWith) }
              : null
          });
        }
      }
    } catch (err) {
      console.warn('[FactVerification LLM optional step skipped]:', err.message?.slice(0, 120));
    }
  }


  const { counts, rubricCounts, trustScore, verdictCode, verdict } = scoreAndSummarizeFindings(findings, slopReport);

  return {
    trustScore,
    verdictCode,
    verdict,
    counts,
    rubricCounts,
    slopScore: slopReport.score,
    slopPenalty: slopReport.slopPenalty,
    styleIssues: slopReport.issues,
    editorialMetrics: slopReport.metrics,
    llmUsed,
    hasSourceDossier,
    checkedEntitiesCount: snap.leaders.length + snap.units.length + allOfficialDocsCount,
    findings,
    checkedAt: new Date().toISOString()
  };
}

/**
 * Kiem chung chuyen sau 1 doan van khi BTV hoi "cho nay co sao khong?" / "kiem tra doan nay giup toi"
 * Chay deterministic ground-truth + RAG lookup + optional LLM 5-level audit -> QUA / CẦN XÁC MINH / CHẶN
 */
async function auditPassageFactCheck({
  passage = '',
  fullArticle = '',
  sourceText = '',
  attachedFiles = [],
  useLlm = true,
  apiKey = '',
  groqApiKey = ''
} = {}) {
  const cleanPassage = stripHtmlToPlain(passage);
  const cleanFull = stripHtmlToPlain(fullArticle);

  if (!cleanPassage || cleanPassage.length < 5) {
    return {
      verdict: FACT_VERDICT_LEVELS.CAN_XAC_MINH,
      summary: 'Đoạn văn quá ngắn hoặc trống nên chưa thể kiểm chứng.',
      trustScore: 100,
      slopScore: 100,
      styleIssues: [],
      items: [],
      ragCitations: [],
      llmUsed: false,
      disclaimer: 'Bản soát tự động giúp giảm rủi ro; biên tập viên vẫn cần đối chiếu lại văn bản gốc và chịu trách nhiệm cuối trước khi đăng.',
      checkedAt: new Date().toISOString()
    };
  }

  // 1. Deterministic audit on the passage
  const [detReport, snap] = await Promise.all([
    verifyArticleFacts({
      bodyHtml: passage,
      sourceText,
      attachedFiles,
      useLlm: false
    }),
    getOfficialGroundTruthSnapshot().catch(() => ({ leaders: [], units: [] }))
  ]);

  const knownDirectoryNamesNorm = new Set();
  for (const leader of (snap?.leaders || [])) {
    const c = normalizeVietnamese(extractCorePersonName(leader.name));
    if (c) knownDirectoryNamesNorm.add(c);
  }
  for (const unit of (snap?.units || [])) {
    [unit.leader, unit.deputy, unit.banChapHanhText].forEach((raw) => {
      if (!raw) return;
      String(raw).split(/[,;]+/).forEach((part) => {
        const core = normalizeVietnamese(extractCorePersonName(part.replace(/\([^)]*\)/g, '').trim()));
        if (core && core.split(' ').length >= 2) knownDirectoryNamesNorm.add(core);
      });
    });
  }

  // 2. RAG lookup for official TDMU context
  const activeGemini = getValidGeminiKey(apiKey);
  const activeGroq = getValidGroqKey(groqApiKey);
  const ragSearch = await searchKnowledgeBase(cleanPassage.slice(0, 300), {
    topK: 5,
    apiKey: activeGemini
  }).catch(() => ({ results: [] }));
  const ragResults = ragSearch?.results || [];
  const ragContext = ragResults
    .map((r, i) => `[RAG-${i + 1}] ${r.citation} (Hiệu lực: ${r.effectiveStatus}): ${r.snippet}`)
    .join('\n');

  const items = [];
  const itemMetaEntries = [];
  const seenItemKeys = new Set();

  const pushAuditItem = (item) => {
    const dedupKey = `${item.level}|${normalizeVietnamese(item.claim).slice(0, 70)}`;
    if (seenItemKeys.has(dedupKey)) return false;

    const candidateMeta = {
      level: item.level,
      _sig: extractFindingSemanticAnchors(item, knownDirectoryNamesNorm)
    };
    const overlapIdx = itemMetaEntries.findIndex((ex) => isOverlappingFinding(ex, candidateMeta));
    if (overlapIdx >= 0) {
      // Merge richer suggestion/reason from LLM into deterministic finding if deterministic lacked one
      const existing = items[overlapIdx];
      if (existing && !existing.suggestion && item.suggestion) {
        existing.suggestion = item.suggestion;
      }
      return false;
    }

    seenItemKeys.add(dedupKey);
    itemMetaEntries.push(candidateMeta);
    items.push(item);
    return true;
  };

  for (const f of detReport.findings) {
    pushAuditItem({
      claim: f.claim,
      category: f.category || '',
      level: f.rubricLevel,
      levelLabel: f.rubricLabel,
      severity: f.severity,
      reason: f.evidence,
      sourceRef: f.sourceRef,
      suggestion: f.suggestedFix
        ? `Sửa "${f.suggestedFix.findText}" thành "${f.suggestedFix.replaceWith}"`
        : (f.rubricLevel === 'KHONG_CO_TRONG_NGUON' ? 'Xác minh với nguồn gốc hoặc thay bằng [cần bổ sung]' : ''),
      origin: 'deterministic'
    });
  }

  // 3. Optional LLM 5-level critique ("chỗ này có sao không?")
  let llmUsed = false;
  let llmSummary = '';
  let llmVerdict = null;

  if (useLlm && (activeGemini || activeGroq)) {
    try {
      const combinedSource = [
        sourceText || '',
        ...(Array.isArray(attachedFiles) ? attachedFiles.map((f) => `[Tệp: ${f.name || 'Tài liệu'}]\n${f.markdown || f.rawText || f.text || ''}`) : [])
      ].filter(Boolean).join('\n\n');

      const auditPrompt = buildPassageAuditPrompt({
        passage: cleanPassage,
        fullArticle: cleanFull,
        sourceText: combinedSource,
        ragContext,
        deterministicFindings: detReport.findings
      });

      let rawText = '';
      if (activeGemini) {
        const ai = new GoogleGenAI({ apiKey: activeGemini });
        const resp = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: auditPrompt,
          config: { responseMimeType: 'application/json', temperature: 0.1 }
        });
        rawText = resp?.text || '';
      } else if (activeGroq) {
        rawText = await callGroqAPI(auditPrompt, 'Bạn là Kiểm duyệt viên Sự thật Công đoàn TDMU. Trả về duy nhất JSON.', activeGroq, {
          requireJson: true,
          temperature: 0.1,
          maxTokens: 1200
        });
      }

      const parsed = extractJsonFromText(rawText);
      if (parsed && typeof parsed === 'object') {
        llmUsed = true;
        if (typeof parsed.summary === 'string' && parsed.summary.trim()) {
          llmSummary = parsed.summary.trim();
        }
        if ([FACT_VERDICT_LEVELS.QUA, FACT_VERDICT_LEVELS.CAN_XAC_MINH, FACT_VERDICT_LEVELS.CHAN].includes(parsed.verdict)) {
          llmVerdict = parsed.verdict;
        }
        if (Array.isArray(parsed.items)) {
          for (const it of parsed.items.slice(0, 8)) {
            if (!it?.claim) continue;
            const lvl = FACT_RUBRIC_LEVELS[it.level] ? it.level : 'KHONG_CO_TRONG_NGUON';
            pushAuditItem({
              claim: String(it.claim).slice(0, 240),
              category: String(it.category || ''),
              level: lvl,
              levelLabel: FACT_RUBRIC_LEVELS[lvl].label,
              severity: FACT_RUBRIC_LEVELS[lvl].severity,
              reason: String(it.reason || '').slice(0, 360),
              sourceRef: String(it.sourceRef || 'Đối chiếu AI + RAG TDMU'),
              suggestion: String(it.suggestion || '').slice(0, 240),
              origin: 'llm'
            });
          }
        }
      }
    } catch (err) {
      console.warn('[auditPassageFactCheck LLM step skipped]:', err.message?.slice(0, 120));
    }
  }

  // Sort by rubric risk priority: TRAI_NGUON -> GAN_NGUYEN_NHAN -> TU_SUY -> KHONG_CO_TRONG_NGUON -> KHOP_NGUON
  items.sort((a, b) => (FACT_RUBRIC_LEVELS[a.level]?.rank ?? 9) - (FACT_RUBRIC_LEVELS[b.level]?.rank ?? 9));

  const hasTraiNguon = items.some((i) => i.level === 'TRAI_NGUON');
  const hasNeedsCheck = items.some((i) => ['TU_SUY', 'GAN_NGUYEN_NHAN', 'KHONG_CO_TRONG_NGUON'].includes(i.level));

  let verdict = FACT_VERDICT_LEVELS.QUA;
  if (hasTraiNguon || llmVerdict === FACT_VERDICT_LEVELS.CHAN) {
    verdict = FACT_VERDICT_LEVELS.CHAN;
  } else if (hasNeedsCheck || llmVerdict === FACT_VERDICT_LEVELS.CAN_XAC_MINH) {
    verdict = FACT_VERDICT_LEVELS.CAN_XAC_MINH;
  }

  const traiCount = items.filter((i) => i.level === 'TRAI_NGUON').length;
  const warnCount = items.filter((i) => ['TU_SUY', 'GAN_NGUYEN_NHAN', 'KHONG_CO_TRONG_NGUON'].includes(i.level)).length;

  let summary = llmSummary;
  if (!summary) {
    if (verdict === FACT_VERDICT_LEVELS.CHAN) {
      summary = `CHẶN — Phát hiện ${traiCount} điểm trái nguồn so với CSDL Công đoàn TDMU hoặc tài liệu gốc, bắt buộc sửa trước khi đăng.`;
    } else if (verdict === FACT_VERDICT_LEVELS.CAN_XAC_MINH) {
      summary = `CẦN XÁC MINH — Có ${warnCount} chi tiết chưa thấy trong nguồn / cần đối chiếu lại trước khi xuất bản.`;
    } else if (detReport.styleIssues.length > 0) {
      summary = `QUA về dữ kiện, nhưng có ${detReport.styleIssues.length} cụm văn phong AI sáo rỗng nên biên tập lại cho tự nhiên.`;
    } else {
      summary = 'QUA — Chưa phát hiện mâu thuẫn dữ kiện với CSDL Công đoàn TDMU hay hồ sơ nguồn.';
    }
  }

  return {
    verdict,
    summary,
    trustScore: detReport.trustScore,
    slopScore: detReport.slopScore,
    slopPenalty: detReport.slopPenalty,
    styleIssues: detReport.styleIssues,
    rubricCounts: {
      KHOP_NGUON: items.filter((i) => i.level === 'KHOP_NGUON').length,
      TU_SUY: items.filter((i) => i.level === 'TU_SUY').length,
      GAN_NGUYEN_NHAN: items.filter((i) => i.level === 'GAN_NGUYEN_NHAN').length,
      KHONG_CO_TRONG_NGUON: items.filter((i) => i.level === 'KHONG_CO_TRONG_NGUON').length,
      TRAI_NGUON: traiCount
    },
    items,
    ragCitations: ragResults.map((r) => ({
      citation: r.citation,
      title: r.title,
      sourceType: r.sourceType,
      effectiveStatus: r.effectiveStatus,
      snippet: r.snippet
    })),
    llmUsed,
    disclaimer: 'Bản soát tự động giúp giảm rủi ro; biên tập viên vẫn cần đối chiếu lại văn bản gốc và chịu trách nhiệm cuối trước khi đăng.',
    checkedAt: new Date().toISOString()
  };
}

module.exports = {
  verifyArticleFacts,
  auditPassageFactCheck
};
