import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { getLoginUrl } from "@/const";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Message {
  id?: number;
  role: "user" | "assistant";
  content: string;
  createdAt?: Date;
}
interface Conversation {
  id: number;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}



// ─── Session ID ───────────────────────────────────────────────────────────────
function getSessionId(): string {
  let sid = localStorage.getItem("delmon_session_id");
  if (!sid) {
    sid = `sess_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    localStorage.setItem("delmon_session_id", sid);
  }
  return sid;
}

// ─── Markdown Renderer ────────────────────────────────────────────────────────
function MarkdownMessage({ content, streaming }: { content: string; streaming?: boolean }) {
  return (
    <div className={`markdown-content${streaming ? " streaming-cursor" : ""}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}

// ─── Email Subscribe Button ───────────────────────────────────────────────────
function EmailSubscribeButton({ email, name, onSuccess }: { email: string; name: string; onSuccess: () => void }) {
  const subscribeMut = trpc.email.subscribe.useMutation({
    onSuccess: (data) => {
      if (data.isNew) toast.success("تم الاشتراك بنجاح! تحقق من بريدك لرسالة الترحيب");
      else toast.success("بريدك مسجّل بالفعل في قائمة التحديثات");
      onSuccess();
    },
    onError: (err) => toast.error("حدث خطأ: " + err.message),
  });
  return (
    <button
      onClick={() => {
        if (!email || !email.includes("@")) { toast.error("يرجى إدخال بريد إلكتروني صحيح"); return; }
        subscribeMut.mutate({ email, name: name || undefined });
      }}
      disabled={subscribeMut.isPending}
      className="w-full mt-4 flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all duration-150 active:scale-95 disabled:opacity-60"
      style={{ background: "#7a8a2e", color: "white" }}
    >
      {subscribeMut.isPending
        ? <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />جاري التسجيل...</>
        : "اشترك في التحديثات"}
    </button>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function Home() {
  const { user, isAuthenticated, logout } = useAuth();
  const sessionId = getSessionId();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [emailName, setEmailName] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchSources, setSearchSources] = useState<Array<{ title: string; url: string; source: string }>>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const { data: convData, refetch: refetchConvs } = trpc.chat.listConversations.useQuery(
    { sessionId }, { refetchOnWindowFocus: false }
  );
  const { data: msgData } = trpc.chat.getMessages.useQuery(
    { conversationId: activeConvId! }, { enabled: !!activeConvId, refetchOnWindowFocus: false }
  );
  const createConvMut = trpc.chat.createConversation.useMutation();
  const deleteConvMut = trpc.chat.deleteConversation.useMutation();
  const updateTitleMut = trpc.chat.updateTitle.useMutation();

  useEffect(() => {
    const check = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) setSidebarOpen(false);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => { if (convData) setConversations(convData as Conversation[]); }, [convData]);
  useEffect(() => { if (msgData) setMessages(msgData as Message[]); }, [msgData]);
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px";
  };

  const startNewConversation = useCallback(async () => {
    const conv = await createConvMut.mutateAsync({ sessionId });
    if (conv) {
      setActiveConvId(conv.id);
      setMessages([]);
      refetchConvs();
      if (isMobile) setSidebarOpen(false);
    }
  }, [createConvMut, sessionId, refetchConvs, isMobile]);

  const selectConversation = (id: number) => {
    setActiveConvId(id);
    if (isMobile) setSidebarOpen(false);
  };

  const deleteConversation = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteConvMut.mutateAsync({ conversationId: id });
    if (activeConvId === id) { setActiveConvId(null); setMessages([]); }
    refetchConvs();
  };

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isStreaming) return;
    let convId = activeConvId;
    if (!convId) {
      const conv = await createConvMut.mutateAsync({ sessionId });
      if (!conv) { toast.error("فشل إنشاء المحادثة"); return; }
      convId = conv.id;
      setActiveConvId(convId);
    }
    setMessages(prev => [...prev, { role: "user", content: text }, { role: "assistant", content: "" }]);
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "auto";
    setIsStreaming(true);
    setIsSearching(false);
    setSearchSources([]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const resp = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: convId, message: text }),
        signal: ctrl.signal,
      });
      if (!resp.ok || !resp.body) throw new Error("فشل الاتصال بالخادم");
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        for (const line of chunk.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          if (data === "[DONE]") { setIsSearching(false); break; }
          try {
            const parsed = JSON.parse(data);
            if (parsed.searching) {
              setIsSearching(true);
            } else if (parsed.sources) {
              setSearchSources(parsed.sources);
              setIsSearching(false);
            } else if (parsed.content) {
              setIsSearching(false);
              accumulated += parsed.content;
              setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = { role: "assistant", content: accumulated };
                return updated;
              });
            }
          } catch { /* skip */ }
        }
      }
      if (conversations.find(c => c.id === convId)?.title === "محادثة جديدة") {
        const shortTitle = text.length > 45 ? text.substring(0, 45) + "..." : text;
        await updateTitleMut.mutateAsync({ conversationId: convId, title: shortTitle });
      }
      refetchConvs();
    } catch (err: any) {
      if (err.name !== "AbortError") {
        toast.error("حدث خطأ في الاتصال. يرجى المحاولة مرة أخرى.");
        setMessages(prev => prev.slice(0, -1));
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }, [activeConvId, isStreaming, createConvMut, sessionId, conversations, updateTitleMut, refetchConvs]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(input); }
  };
  const stopStreaming = () => { abortRef.current?.abort(); setIsStreaming(false); };

  const formatDate = (date: Date) => {
    const d = new Date(date);
    const diff = Date.now() - d.getTime();
    if (diff < 86400000) return d.toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" });
    if (diff < 604800000) return ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"][d.getDay()];
    return d.toLocaleDateString("ar-SA", { month: "short", day: "numeric" });
  };

  return (
    <div
      className="flex h-screen overflow-hidden"
      style={{ fontFamily: "'Tajawal', 'Cairo', sans-serif", direction: "rtl", background: "#f5f4ef" }}
    >
      {/* Mobile overlay */}
      {isMobile && sidebarOpen && (
        <div className="fixed inset-0 z-20 bg-black/40" onClick={() => setSidebarOpen(false)} />
      )}

      {/* ── Sidebar ── */}
      <aside
        className={`flex flex-col h-full flex-shrink-0 transition-all duration-300 ${
          isMobile ? "fixed z-30 top-0 right-0 h-full shadow-2xl" : "relative"
        } ${sidebarOpen ? (isMobile ? "" : "w-60") : "w-0 overflow-hidden"}`}
        style={{ background: "#1a1f0e", width: isMobile && sidebarOpen ? "260px" : undefined }}
      >
        {/* Logo */}
        <div className="px-4 pt-5 pb-4 border-b" style={{ borderColor: "#252b12" }}>
          <img
            src="/manus-storage/delmon_logo_tight_8803b190.png"
            alt="DELMON"
            className="h-7 w-auto object-contain"
            style={{ filter: "brightness(0) invert(1)" }}
          />
          <p className="text-xs mt-1.5" style={{ color: "#5a6630" }}>المساعد العقاري الذكي</p>
        </div>

        {/* New Chat */}
        <div className="px-3 py-3">
          <button
            onClick={startNewConversation}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-all duration-150 active:scale-95"
            style={{ background: "#7a8a2e", color: "white" }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            محادثة جديدة
          </button>
        </div>

        {/* Conversations */}
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {conversations.length === 0 ? (
            <p className="text-center py-6 text-xs" style={{ color: "#3d4520" }}>لا توجد محادثات سابقة</p>
          ) : (
            <>
              <p className="text-xs px-2 py-1.5 font-semibold" style={{ color: "#3d4520" }}>المحادثات السابقة</p>
              {conversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => selectConversation(conv.id)}
                  className="group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer mb-0.5 transition-all duration-150"
                  style={
                    activeConvId === conv.id
                      ? { background: "rgba(122,138,46,0.18)", borderRight: "2px solid #7a8a2e" }
                      : { borderRight: "2px solid transparent" }
                  }
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate" style={{ color: "#c8d090" }}>{conv.title}</p>
                    <p className="text-xs" style={{ color: "#3d4520" }}>{formatDate(conv.updatedAt)}</p>
                  </div>
                  <button
                    onClick={(e) => deleteConversation(conv.id, e)}
                    className="opacity-0 group-hover:opacity-100 w-5 h-5 flex items-center justify-center rounded text-xs transition-all"
                    style={{ color: "#ff6b6b" }}
                  >✕</button>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-3 py-3 border-t space-y-2" style={{ borderColor: "#252b12" }}>
          <button
            onClick={() => setShowEmailModal(true)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all active:scale-95"
            style={{ background: "rgba(122,156,191,0.08)", color: "#7a9cbf", border: "1px solid rgba(122,156,191,0.2)" }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
            </svg>
            تحديثات السوق بالبريد
          </button>
          {isAuthenticated ? (
            <div className="flex items-center gap-2 px-1">
              <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0" style={{ background: "#7a8a2e" }}>
                {user?.name?.[0] ?? "م"}
              </div>
              <p className="flex-1 text-xs truncate" style={{ color: "#c8d090" }}>{user?.name ?? "مستخدم"}</p>
              <button onClick={logout} className="text-xs" style={{ color: "#3d4520" }}>خروج</button>
            </div>
          ) : (
            <a
              href={getLoginUrl()}
              className="block text-center text-xs py-2 px-3 rounded-lg font-semibold"
              style={{ background: "rgba(122,138,46,0.12)", color: "#9aaa38", border: "1px solid rgba(122,138,46,0.2)" }}
            >
              تسجيل الدخول
            </a>
          )}
        </div>
      </aside>

      {/* ── Main Area ── */}
      <div className="flex flex-col flex-1 min-w-0 h-full">
        {/* Top Bar */}
        <header
          className="flex items-center gap-3 px-4 py-2.5 border-b flex-shrink-0"
          style={{ background: "white", borderColor: "#e8e6de" }}
        >
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1.5 rounded-lg transition-all hover:bg-gray-100 active:scale-95 flex-shrink-0"
            style={{ color: "#7a8a2e" }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="6" x2="21" y2="6"/>
              <line x1="3" y1="12" x2="21" y2="12"/>
              <line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>

          <img
            src="/manus-storage/delmon_logo_tight_8803b190.png"
            alt="DELMON"
            className="h-6 w-auto object-contain flex-shrink-0"
          />

          <div className="flex-1" />

          <a
            href="/fair-value"
            className="flex items-center gap-1.5 text-xs px-2 sm:px-3 py-1.5 rounded-lg font-medium transition-all hover:opacity-80 flex-shrink-0"
            style={{ background: "#f0f2e4", color: "#556020", border: "1px solid #d4d9b8" }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
            تحليل القيمة العادلة
          </a>

          {isAuthenticated ? (
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white flex-shrink-0" style={{ background: "#7a8a2e" }}>
              {user?.name?.[0] ?? "م"}
            </div>
          ) : (
            <a
              href={getLoginUrl()}
              className="text-xs px-3 py-1.5 rounded-lg font-semibold flex-shrink-0"
              style={{ background: "#7a8a2e", color: "white" }}
            >
              دخول
            </a>
          )}
        </header>

        {/* Messages / Welcome */}
        <div className="flex-1 overflow-y-auto" style={{ background: "#f5f4ef" }}>
          {messages.length === 0 ? (
            /* ── Welcome Screen ── */
            <div className="flex flex-col items-center justify-center min-h-full px-6 py-10">
              <div className="w-full max-w-xl">
                {/* Logo + Tagline */}
                <div className="text-center mb-8">
                  <img
                    src="/manus-storage/delmon_logo_tight_8803b190.png"
                    alt="DELMON"
                    className="h-10 w-auto object-contain mx-auto mb-3"
                  />
                  <p className="text-sm" style={{ color: "#7a8a2e" }}>
                    مستشارك المتخصص في السوق العقاري السعودي
                  </p>
                </div>

                {/* Fair Value CTA */}
                <a
                  href="/fair-value"
                  className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl border transition-all hover:shadow-sm"
                  style={{ background: "white", borderColor: "#c8cfa8", color: "#1e2210" }}
                >
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: "#f0f2e4" }}>
                    <img src="/manus-storage/sar_symbol_ea618ef5.png" alt="ريال" className="w-5 h-5 object-contain" style={{ filter: "invert(40%) sepia(50%) saturate(400%) hue-rotate(50deg)" }} />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold">تحليل القيمة العادلة للمشاريع</p>
                    <p className="text-xs" style={{ color: "#6b7560" }}>تقييم احترافي وفق RICS / IVSC بالمناهج الثلاثة</p>
                  </div>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#7a8a2e" strokeWidth="2" style={{ transform: "rotate(180deg)", flexShrink: 0 }}>
                    <path d="M9 18l6-6-6-6"/>
                  </svg>
                </a>
              </div>
            </div>
          ) : (
            /* ── Messages ── */
            <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">
              {/* ── Search Indicator ── */}
              {isSearching && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs" style={{ background: "#f0f2e4", color: "#556020", border: "1px solid #d4d9b8", maxWidth: "fit-content" }}>
                  <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin flex-shrink-0" />
                  جاري البحث في المصادر العقارية...
                </div>
              )}
              {/* ── Search Sources ── */}
              {searchSources.length > 0 && !isSearching && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-xs font-semibold" style={{ color: "#7a8a2e" }}>مصادر البحث:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {searchSources.map((s, i) => (
                      <a
                        key={i}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs transition-all hover:opacity-80"
                        style={{ background: "white", border: "1px solid #d4d9b8", color: "#556020" }}
                      >
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                        </svg>
                        {s.source}
                      </a>
                    ))}
                  </div>
                </div>
              )}
              {messages.map((msg, idx) => (
                <div key={idx} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-white text-xs font-bold"
                    style={{ background: msg.role === "user" ? "#7a9cbf" : "#7a8a2e" }}
                  >
                    {msg.role === "user" ? (user?.name?.[0] ?? "أ") : "د"}
                  </div>
                  <div
                    className={`max-w-[78%] rounded-2xl px-4 py-3 ${msg.role === "user" ? "rounded-tr-sm" : "rounded-tl-sm"}`}
                    style={
                      msg.role === "user"
                        ? { background: "#7a8a2e", color: "white" }
                        : { background: "white", border: "1px solid #e8e6de", color: "#1e2210" }
                    }
                  >
                    {msg.role === "user" ? (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <MarkdownMessage
                        content={msg.content}
                        streaming={isStreaming && idx === messages.length - 1 && msg.content === ""}
                      />
                    )}
                    {isStreaming && idx === messages.length - 1 && msg.role === "assistant" && msg.content === "" && (
                      <div className="flex gap-1 items-center py-1">
                        {[0, 150, 300].map((d) => (
                          <span key={d} className="w-2 h-2 rounded-full animate-bounce" style={{ background: "#7a8a2e", animationDelay: `${d}ms` }} />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* ── Input Area ── */}
        <div className="flex-shrink-0 border-t px-2 sm:px-4 py-3" style={{ background: "white", borderColor: "#e8e6de" }}>
          <div className="flex items-end gap-2 max-w-2xl mx-auto">
            <div
              className="flex-1 flex items-end gap-2 rounded-xl border px-4 py-2 transition-all"
              style={{ background: "#f5f4ef", borderColor: "#e8e6de" }}
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder="اكتب سؤالك العقاري... (Enter للإرسال)"
                rows={1}
                disabled={isStreaming}
                className="flex-1 resize-none bg-transparent text-sm leading-relaxed outline-none"
                style={{
                  fontFamily: "'Tajawal', 'Cairo', sans-serif",
                  direction: "rtl",
                  color: "#1e2210",
                  maxHeight: "160px",
                  minHeight: "24px",
                }}
              />
            </div>
            {isStreaming ? (
              <button
                onClick={stopStreaming}
                className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-all active:scale-95"
                style={{ background: "#ff6b6b", color: "white" }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="4" y="4" width="16" height="16" rx="2"/>
                </svg>
              </button>
            ) : (
              <button
                onClick={() => sendMessage(input)}
                disabled={!input.trim()}
                className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-all active:scale-95 disabled:opacity-40"
                style={{ background: input.trim() ? "#7a8a2e" : "#d4d9b8", color: "white" }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="22" y1="2" x2="11" y2="13"/>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                </svg>
              </button>
            )}
          </div>
          <p className="text-center mt-2 text-xs" style={{ color: "#b8b5a8" }}>
            DELMON · مجموعة دلمون القابضة للاستثمار
          </p>
        </div>
      </div>

      {/* ── Email Modal ── */}
      {showEmailModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.45)", backdropFilter: "blur(4px)" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowEmailModal(false); }}
        >
          <div
            className="w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl"
            style={{ background: "white", fontFamily: "'Tajawal', sans-serif", direction: "rtl" }}
          >
            <div className="px-5 py-4 flex items-center gap-3" style={{ background: "#1a1f0e" }}>
              <img
                src="/manus-storage/delmon_logo_tight_8803b190.png"
                alt="DELMON"
                className="h-6 w-auto object-contain"
                style={{ filter: "brightness(0) invert(1)" }}
              />
              <div className="flex-1" />
              <button onClick={() => setShowEmailModal(false)} className="text-white opacity-50 hover:opacity-100 text-lg leading-none">×</button>
            </div>
            <div className="p-5">
              <p className="text-sm font-semibold mb-1" style={{ color: "#1e2210" }}>اشترك في تحديثات السوق العقاري</p>
              <p className="text-xs mb-4" style={{ color: "#6b7560" }}>
                تسعير السوق، أخبار الصفقات، التحليل الاستثماري، والتغييرات التنظيمية — مباشرةً إلى بريدك.
              </p>
              <div className="space-y-3">
                <input
                  type="text"
                  value={emailName}
                  onChange={e => setEmailName(e.target.value)}
                  placeholder="الاسم"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#e8e6de", background: "#f5f4ef", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
                <input
                  type="email"
                  value={emailInput}
                  onChange={e => setEmailInput(e.target.value)}
                  placeholder="البريد الإلكتروني"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#e8e6de", background: "#f5f4ef", color: "#1e2210", fontFamily: "'Tajawal', sans-serif", direction: "ltr", textAlign: "right" }}
                />
              </div>
              <EmailSubscribeButton
                email={emailInput}
                name={emailName}
                onSuccess={() => { setShowEmailModal(false); setEmailInput(""); setEmailName(""); }}
              />
              <p className="text-xs text-center mt-3" style={{ color: "#b8b5a8" }}>يمكنك إلغاء الاشتراك في أي وقت.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
