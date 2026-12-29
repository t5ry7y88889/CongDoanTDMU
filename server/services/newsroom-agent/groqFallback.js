const { fixVietnameseFont } = require('../dichVuDocTaiLieu.service');

/**
 * Groq OpenAI-Compatible Tool-Calling Loop (giữ khả năng sửa bài & tra DB khi Gemini 429)
 * Schemas giữ cực gọn để tổng token payload luôn nằm thấp hơn ngưỡng ITPM 7k-8k của Groq.
 */
const GROQ_TOOL_SCHEMAS = [
  {
    type: 'function',
    function: {
      name: 'lookup_official_info',
      description: 'Tra CSDL Công đoàn TDMU (BCH, 16 Tổ CĐ, văn bản, phúc lợi, địa chỉ).',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          entityType: { type: 'string', enum: ['all', 'leaders', 'units', 'boards', 'documents', 'welfare', 'site'] }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_knowledge_base',
      description: 'Tìm Hybrid RAG trong Kho Tri Thức TDMU.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          topK: { type: 'number' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'verify_article_facts',
      description: 'Kiểm chứng sự thật toàn bài (5 mức + slopScore).',
      parameters: {
        type: 'object',
        properties: { useLlm: { type: 'boolean' } }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'critique_passage_or_draft',
      description: 'Soát sự thật & văn phong CHỈ ĐỌC (không sửa bài).',
      parameters: {
        type: 'object',
        properties: {
          passage: { type: 'string' },
          focusQuestion: { type: 'string' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'fetch_style_exemplars',
      description: 'Lấy bài mẫu văn phong đã xuất bản TDMU.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          category: { type: 'string' },
          limit: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_media_assets',
      description: 'Tìm ảnh thật trong Kho ảnh TDMU.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          limit: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'place_or_swap_photo',
      description: 'Chèn/đổi ảnh tại khối B# hoặc đặt ảnh bìa.',
      parameters: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['insert_after', 'swap_block', 'set_cover'] },
          blockId: { type: 'string' },
          imageUrl: { type: 'string' },
          caption: { type: 'string' }
        },
        required: ['mode', 'imageUrl', 'caption']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_ai_image',
      description: 'Tạo ảnh minh họa AI khi người dùng yêu cầu.',
      parameters: {
        type: 'object',
        properties: {
          prompt: { type: 'string' },
          style: { type: 'string', enum: ['photojournalism', 'ceremony', 'poster_art', 'sports_culture', 'welfare'] },
          aspectRatio: { type: 'string', enum: ['16:9', '4:3', '1:1', '3:4', '9:16'] }
        },
        required: ['prompt']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_document_blocks',
      description: 'Đọc toàn văn HTML các khối B1..Bn (bắt buộc trước khi vá khối rút gọn).',
      parameters: {
        type: 'object',
        properties: {
          blockIds: { type: 'array', items: { type: 'string' } }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'patch_article_blocks',
      description: 'Vá khối B# (phải đọc toàn văn trước; cấm viết tắt "..." hoặc đổi người phát biểu).',
      parameters: {
        type: 'object',
        properties: {
          patches: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                op: { type: 'string', enum: ['replace', 'insert_after', 'insert_before', 'delete', 'append', 'prepend'] },
                blockId: { type: 'string' },
                html: { type: 'string' }
              },
              required: ['op']
            }
          },
          reason: { type: 'string' }
        },
        required: ['patches']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'insert_design_block',
      description: 'Chèn hộp quote_box, policy_box, data_table, photo_pair.',
      parameters: {
        type: 'object',
        properties: {
          blockType: { type: 'string', enum: ['quote_box', 'policy_box', 'data_table', 'photo_pair'] },
          afterBlockId: { type: 'string' },
          speaker: { type: 'string' },
          role: { type: 'string' },
          quote: { type: 'string' },
          title: { type: 'string' },
          deadline: { type: 'string' },
          target: { type: 'string' },
          contact: { type: 'string' },
          steps: { type: 'array', items: { type: 'string' } },
          caption: { type: 'string' },
          headers: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } }
        },
        required: ['blockType']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'find_and_replace',
      description: 'Tìm và thay cụm từ/tên/ngày/số liệu trên bài viết.',
      parameters: {
        type: 'object',
        properties: {
          findText: { type: 'string' },
          replaceWith: { type: 'string' },
          scope: { type: 'string', enum: ['all', 'body', 'sapo', 'title'] }
        },
        required: ['findText', 'replaceWith']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_headline',
      description: 'Cập nhật tiêu đề bài viết.',
      parameters: { type: 'object', properties: { newHeadline: { type: 'string' } }, required: ['newHeadline'] }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_sapo',
      description: 'Cập nhật đoạn Sapo.',
      parameters: { type: 'object', properties: { newSapo: { type: 'string' } }, required: ['newSapo'] }
    }
  }
];

function getGroqToolFallbackModels() {
  return [...new Set([
    process.env.GROQ_TOOL_MODEL ? String(process.env.GROQ_TOOL_MODEL).trim() : '',
    'openai/gpt-oss-120b',
    'qwen/qwen3.8-27b'
  ].filter(Boolean))];
}

async function runGroqToolCallingFallback({ groqApiKey, systemPrompt, messages, tools, emit }) {
  const compactSystemPrompt = String(systemPrompt || '').slice(0, 7500);
  const baseConvo = [
    { role: 'system', content: compactSystemPrompt },
    ...(Array.isArray(messages) ? messages : [])
      .slice(-8)
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: String(m.text || m.content || '').trim().slice(0, 2500)
      }))
      .filter((m) => m.content.length > 0)
  ];
  if (baseConvo.length <= 1) return false;

  const candidateModels = getGroqToolFallbackModels();

  for (const modelName of candidateModels) {
    const convo = baseConvo.map((m) => ({ ...m }));
    let produced = false;
    let modelFailedBeforeOutput = false;

    for (let step = 0; step < 5; step++) {
      let res;
      try {
        res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqApiKey}`
          },
          body: JSON.stringify({
            model: modelName,
            messages: convo,
            tools: GROQ_TOOL_SCHEMAS,
            tool_choice: 'auto',
            temperature: 0.25,
            max_tokens: 1600
          }),
          signal: AbortSignal.timeout(25000)
        });
      } catch (netErr) {
        console.warn(`[Groq Tool Fallback ${modelName} network/timeout]:`, netErr.message);
        if (!produced) modelFailedBeforeOutput = true;
        break;
      }

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        console.warn(`[Groq Tool Fallback ${modelName} HTTP ${res.status}]:`, errBody.slice(0, 200));
        if (!produced) modelFailedBeforeOutput = true;
        break;
      }

      const data = await res.json();
      const msg = data?.choices?.[0]?.message;
      if (!msg) break;

      if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
        convo.push({ role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls });
        for (const tc of msg.tool_calls) {
          const name = tc.function?.name;
          let args = {};
          try {
            args = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch {}
          emit('tool-call', { toolName: name, toolCallId: tc.id, args });
          let result = { error: `Không hỗ trợ công cụ ${name}` };
          if (tools[name] && typeof tools[name].execute === 'function') {
            try {
              result = await tools[name].execute(args);
            } catch (toolErr) {
              result = { error: toolErr.message };
            }
          }
          produced = true;
          emit('tool-result', { toolName: name, toolCallId: tc.id, result });
          convo.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(result).slice(0, 5000)
          });
        }
        continue;
      }

      if (msg.content && msg.content.trim()) {
        produced = true;
        emit('text-delta', { delta: fixVietnameseFont(msg.content.trim()) });
      }
      break;
    }

    if (produced) return true;
    if (!modelFailedBeforeOutput) return false;
  }

  return false;
}

module.exports = {
  GROQ_TOOL_SCHEMAS,
  getGroqToolFallbackModels,
  runGroqToolCallingFallback
};
