import { useLocation } from "wouter";

const DELMON_LOGO_URL = "/manus-storage/delmon_logo_tight_8803b190.png";

export default function NotFound() {
  const [, setLocation] = useLocation();

  return (
    <div
      dir="rtl"
      className="min-h-screen flex flex-col items-center justify-center"
      style={{ background: "linear-gradient(135deg, #f8f9f4 0%, #eef2f7 100%)" }}
    >
      {/* Header bar */}
      <div
        className="fixed top-0 right-0 left-0 flex items-center justify-between px-6 py-3 z-10"
        style={{ background: "#2c3e1a", borderBottom: "1px solid #3a5022" }}
      >
        <img
          src={DELMON_LOGO_URL}
          alt="DELMON"
          className="h-8 object-contain"
          style={{ filter: "invert(1) brightness(2)" }}
        />
        <span className="text-sm font-medium" style={{ color: "#7a9cbf", fontFamily: "Tajawal, sans-serif" }}>
          المساعد العقاري الذكي
        </span>
      </div>

      {/* Main content */}
      <div className="flex flex-col items-center text-center px-6 mt-16" style={{ fontFamily: "Tajawal, sans-serif" }}>
        {/* 404 number */}
        <div
          className="text-9xl font-black mb-2 select-none"
          style={{ color: "#7a8a2e", opacity: 0.15, lineHeight: 1 }}
        >
          404
        </div>

        {/* Icon */}
        <div
          className="w-20 h-20 rounded-full flex items-center justify-center mb-6 -mt-8"
          style={{ background: "#fff", boxShadow: "0 4px 24px rgba(122,138,46,0.15)", border: "2px solid #e8ecda" }}
        >
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#7a8a2e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>

        <h1 className="text-2xl font-bold mb-2" style={{ color: "#2c3e1a" }}>
          الصفحة غير موجودة
        </h1>
        <p className="text-base mb-8 max-w-sm leading-relaxed" style={{ color: "#6b7280" }}>
          الرابط الذي تبحث عنه غير موجود أو تم نقله. يمكنك العودة للرئيسية أو بدء محادثة جديدة مع المساعد.
        </p>

        {/* Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs">
          <button
            onClick={() => setLocation("/")}
            className="flex-1 flex items-center justify-center gap-2 py-3 px-5 rounded-xl font-semibold text-white transition-all duration-200 hover:opacity-90 active:scale-95"
            style={{ background: "#7a8a2e", fontSize: "0.95rem" }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            العودة للرئيسية
          </button>
          <button
            onClick={() => setLocation("/")}
            className="flex-1 flex items-center justify-center gap-2 py-3 px-5 rounded-xl font-semibold transition-all duration-200 hover:opacity-90 active:scale-95"
            style={{ background: "#eef2f7", color: "#7a9cbf", fontSize: "0.95rem", border: "1px solid #c8d8e8" }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            محادثة جديدة
          </button>
        </div>

        {/* Footer */}
        <p className="mt-12 text-xs" style={{ color: "#9ca3af" }}>
          DELMON · مجموعة دلمون القابضة للاستثمار
        </p>
      </div>
    </div>
  );
}
