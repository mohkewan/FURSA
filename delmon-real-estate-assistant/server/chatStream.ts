import { Request, Response } from "express";
import { invokeLLM } from "./_core/llm";
import { addMessage, getConversationById, getMessagesByConversation, updateConversationTitle } from "./db";
import { buildSystemPrompt } from "./routers";
import {
  buildRealEstateQuery,
  searchWeb,
  formatSearchResultsForContext,
  needsWebSearch,
  buildNoLiveResultsNotice,
} from "./webSearch";

export async function handleChatStream(req: Request, res: Response) {
  try {
    const { conversationId, message } = req.body as {
      conversationId: number;
      message: string;
    };

    if (!conversationId || !message) {
      res.status(400).json({ error: "conversationId and message are required" });
      return;
    }

    // Verify conversation exists
    const conversation = await getConversationById(conversationId);
    if (!conversation) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    // Save user message
    await addMessage({ conversationId, role: "user", content: message });

    // Get conversation history
    const history = await getMessagesByConversation(conversationId);
    const historyMessages = history.slice(-20).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

    // Auto-generate title from first user message
    if (history.length <= 1 && conversation.title === "محادثة جديدة") {
      const shortTitle = message.length > 50 ? message.substring(0, 50) + "..." : message;
      await updateConversationTitle(conversationId, shortTitle);
    }

    // Set up SSE headers
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    let finished = false;
    res.on("close", () => { finished = true; });

    // ── البحث الذكي على الإنترنت ──────────────────────────────────────────────
    let webSearchContext = "";
    let searchSources: Array<{ title: string; url: string; source: string }> = [];

    if (needsWebSearch(message)) {
      try {
        // إرسال حدث "جاري البحث" للواجهة
        if (!finished) {
          res.write(`data: ${JSON.stringify({ searching: true, query: message })}\n\n`);
        }

        const searchQuery = buildRealEstateQuery(message);
        const searchResults = await searchWeb(searchQuery, 5);

        if (searchResults.results.length > 0) {
          webSearchContext = formatSearchResultsForContext(searchResults);
          searchSources = searchResults.results.map(r => ({
            title: r.title,
            url: r.url,
            source: r.source,
          }));

          // إرسال المصادر الحقيقية للواجهة
          if (!finished) {
            res.write(`data: ${JSON.stringify({ sources: searchSources })}\n\n`);
          }
        } else if (searchResults.attemptedButEmpty) {
          // فشل البحث الحي فعلاً — إشعار صريح لـ LLM بدل حقن روابط مُلفّقة
          // (كانت buildFallbackResults() القديمة تُرجع هنا مصادر وهمية —
          //  تمت إزالتها لأنها تناقض "القاعدة ٢" في buildSystemPrompt)
          webSearchContext = buildNoLiveResultsNotice(message);
          if (!finished) {
            res.write(`data: ${JSON.stringify({ searchFailed: true })}\n\n`);
          }
        }
      } catch (searchError) {
        console.error("[ChatStream] Web search failed:", searchError);
        // نكمل بدون بحث إذا فشل بشكل غير متوقع — بلا تلفيق مصادر
        webSearchContext = buildNoLiveResultsNotice(message);
      }
    }

    // ── بناء رسالة المستخدم مع سياق البحث ────────────────────────────────────
    const userMessageWithContext = webSearchContext
      ? `${message}\n\n${webSearchContext}\n\nاستخدم البيانات أعلاه من الإنترنت في إجابتك إذا كانت ذات صلة، واذكر المصادر.`
      : message;

    // Replace last user message in history with enriched version
    const enrichedHistory = [...historyMessages];
    if (enrichedHistory.length > 0 && enrichedHistory[enrichedHistory.length - 1].role === "user") {
      enrichedHistory[enrichedHistory.length - 1] = {
        role: "user",
        content: userMessageWithContext,
      };
    }

    // ── استدعاء نموذج الذكاء الاصطناعي مع streaming ─────────────────────────
    const systemPrompt = buildSystemPrompt();
    const llmResponse = await fetch(`${process.env.BUILT_IN_FORGE_API_URL}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.BUILT_IN_FORGE_API_KEY}`,
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-5",
        stream: true,
        messages: [
          { role: "system", content: systemPrompt },
          ...enrichedHistory,
        ],
      }),
    });

    if (!llmResponse.ok || !llmResponse.body) {
      if (!finished) {
        res.write(`data: ${JSON.stringify({ error: "LLM request failed" })}\n\n`);
        res.end();
      }
      return;
    }

    const reader = llmResponse.body.getReader();
    const decoder = new TextDecoder();
    let fullContent = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (finished) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n");

      for (const line of lines) {
        if (finished) break;
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6).trim();
        if (data === "[DONE]") {
          res.write(`data: [DONE]\n\n`);
          break;
        }
        try {
          const parsed = JSON.parse(data);
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            fullContent += delta;
            res.write(`data: ${JSON.stringify({ content: delta })}\n\n`);
          }
        } catch {
          // skip malformed JSON
        }
      }
    }

    // ── إصلاح تنسيق الأرقام في الرد ─────────────────────────────────────────
    // تصحيح الأرقام المبتورة: 1,700,0 → 1,700,000 | 1700000 → 1,700,000
    if (fullContent) {
      fullContent = fullContent.replace(/(\d{1,3}(?:,\d{3})+),(\d{1,2})(?=[^\d,]|$)/g, (match, prefix, suffix) => {
        const paddedSuffix = suffix.padEnd(3, '0');
        return `${prefix},${paddedSuffix}`;
      });
    }

    // Save assistant response
    if (fullContent && !finished) {
      await addMessage({ conversationId, role: "assistant", content: fullContent });
    }

    if (!finished) {
      res.write(`data: [DONE]\n\n`);
      res.end();
    }
  } catch (error) {
    console.error("[ChatStream] Error:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "Internal server error" });
    }
  }
}
