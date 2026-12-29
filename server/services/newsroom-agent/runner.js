const { ToolLoopAgent } = require('ai');
const { createGoogleGenerativeAI } = require('@ai-sdk/google');
const { fixVietnameseFont } = require('../dichVuDocTaiLieu.service');
const { isGeminiQuotaExhausted, callGroqAPI } = require('../dichVuAI.service');
const { getChannelCredentials } = require('../dichVuCauHinhKenh.service');
const { buildNewsroomSystemPrompt } = require('./systemPrompts');
const { createNewsroomTools } = require('./tools');
const { runGroqToolCallingFallback } = require('./groqFallback');

/**
 * Điều phối chính Agent: Stream Text + Tool Loop (ReAct)
 */
async function executeNewsroomAgent({
  messages = [],
  context = {},
  apiKey,
  groqApiKey,
  cloudflareAccountId,
  cloudflareApiToken,
  falApiKey,
  uploadedBy,
  onEvent
}) {
  const activeKey = apiKey || process.env.GEMINI_API_KEY;
  const activeGroq = groqApiKey || process.env.GROQ_API_KEY;

  const emit = (type, data) => {
    if (onEvent) onEvent({ type, ...data });
  };

  const lastUserMsg = [...messages].reverse().find((m) => m.sender === 'user')?.text || '';

  const tools = createNewsroomTools(
    context,
    (toolName, statusText) => {
      emit('tool-status', { toolName, statusText });
    },
    {
      apiKey: activeKey,
      groqApiKey: activeGroq,
      cloudflareAccountId: cloudflareAccountId || context.cloudflareAccountId || '',
      cloudflareApiToken: cloudflareApiToken || context.cloudflareApiToken || '',
      falApiKey: falApiKey || context.falApiKey || '',
      uploadedBy: uploadedBy ?? context.uploadedBy ?? null,
      latestUserMessage: lastUserMsg
    }
  );

  const publicDomain = (getChannelCredentials()?.web?.domain || process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '');
  const articleLinkPattern = publicDomain ? `${publicDomain}/bai-viet?id=...` : '/bai-viet?id=...';

  if (!activeKey && !activeGroq) {
    emit('error', { error: 'Chưa cấu hình Gemini hoặc Groq API Key cho Trợ lý AI Copilot.' });
    return;
  }

  const dynamicInstructions = buildNewsroomSystemPrompt({ context, articleLinkPattern });
  const errorReasons = [];

  // 1. Thử Google Gemini ToolLoopAgent (hỗ trợ gọi công cụ trực tiếp)
  if (activeKey && !isGeminiQuotaExhausted()) {
    const candidateModels = ['gemini-2.5-flash', 'gemini-flash-lite-latest'];
    for (const modelName of candidateModels) {
      try {
        const google = createGoogleGenerativeAI({ apiKey: activeKey });
        const model = google(modelName);

        const formattedMessages = (Array.isArray(messages) ? messages : [])
          .map((m) => ({
            role: m.sender === 'user' ? 'user' : 'assistant',
            content: String(m.text || m.content || '').trim()
          }))
          .filter((m) => m.content.length > 0);
        if (formattedMessages.length === 0) {
          throw new Error('Tin nhắn gửi tới Trợ lý AI bị rỗng.');
        }

        const agent = new ToolLoopAgent({
          model,
          instructions: dynamicInstructions,
          tools
        });

        const streamPromise = agent.stream({
          messages: formattedMessages,
          maxRetries: 1
        });
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Gemini API connection timeout (25s)')), 25000)
        );

        const streamRes = await Promise.race([streamPromise, timeoutPromise]);

        let hasError = false;
        let producedOutput = false;
        for await (const part of streamRes.fullStream) {
          if (part.type === 'error') {
            const errMsg = part.error?.message || String(part.error || 'Lỗi stream Gemini');
            console.warn(`⚠️ Gemini ToolLoopAgent (${modelName}) stream lỗi:`, errMsg);
            errorReasons.push(`Gemini (${modelName}): ${errMsg}`);
            hasError = true;
            break;
          } else if (part.type === 'tool-call') {
            producedOutput = true;
            emit('tool-call', {
              toolName: part.toolName,
              toolCallId: part.toolCallId,
              args: part.args || part.input || {}
            });
          } else if (part.type === 'tool-result') {
            producedOutput = true;
            const toolOutput = part.output || part.result;
            emit('tool-result', {
              toolName: part.toolName,
              toolCallId: part.toolCallId,
              result: toolOutput
            });
          } else if (part.type === 'text-delta') {
            const delta = part.text || part.textDelta || '';
            if (delta) {
              producedOutput = true;
              emit('text-delta', { delta });
            }
          }
        }

        if (!hasError && producedOutput) {
          emit('finish', { success: true });
          return;
        }
        if (!hasError && !producedOutput) {
          errorReasons.push(`Gemini (${modelName}): Không trả về nội dung.`);
        }
      } catch (err) {
        const msg = err.message || String(err);
        console.warn(`⚠️ Gemini ToolLoopAgent (${modelName}) thất bại:`, msg.slice(0, 150));
        errorReasons.push(`Gemini (${modelName}): ${msg.slice(0, 150)}`);
        continue;
      }
    }
  }

  // 2. Fallback sang Groq Cloud LLM CÓ HỖ TRỢ TOOL CALLING (openai/gpt-oss-120b -> qwen/qwen3.8-27b)
  if (activeGroq && lastUserMsg.trim()) {
    try {
      const groqOk = await runGroqToolCallingFallback({
        groqApiKey: activeGroq,
        systemPrompt: dynamicInstructions,
        messages,
        tools,
        emit
      });
      if (groqOk) {
        emit('finish', { success: true });
        return;
      }

      const groqReply = await callGroqAPI(lastUserMsg, dynamicInstructions, activeGroq, {
        requireJson: false,
        maxTokens: 1500,
        temperature: 0.4
      });
      if (groqReply && groqReply.trim()) {
        emit('text-delta', { delta: fixVietnameseFont(groqReply.trim()) });
        emit('finish', { success: true });
        return;
      }
      errorReasons.push('Groq: Phản hồi rỗng.');
    } catch (gErr) {
      errorReasons.push(`Groq: ${gErr.message || String(gErr)}`);
    }
  }

  // 3. Fail-Loud: Báo lỗi rõ ràng khi cả Gemini và Groq đều không thực thi được
  emit('error', {
    error: `Trợ lý AI không phản hồi được. Chi tiết: ${errorReasons.join(' | ') || 'Không có API Key hợp lệ.'}`
  });
}

module.exports = { executeNewsroomAgent };
