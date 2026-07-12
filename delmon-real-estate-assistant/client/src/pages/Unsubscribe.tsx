import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";

export default function Unsubscribe() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [email, setEmail] = useState("");

  const unsubscribeMutation = trpc.email.unsubscribe.useMutation({
    onSuccess: () => setStatus("success"),
    onError: () => setStatus("error"),
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    if (!token) {
      setStatus("error");
      return;
    }
    try {
      const decoded = atob(token);
      setEmail(decoded);
      unsubscribeMutation.mutate({ email: decoded });
    } catch {
      setStatus("error");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      dir="rtl"
      className="min-h-screen flex items-center justify-center"
      style={{ background: "linear-gradient(135deg, #1e2210 0%, #2d3415 100%)" }}
    >
      <div className="bg-white rounded-2xl shadow-2xl p-10 max-w-md w-full text-center">
        {/* Logo */}
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center text-white text-2xl font-black mx-auto mb-4"
          style={{ background: "#7a8a2e" }}
        >
          د
        </div>
        <h1 className="text-2xl font-black mb-1" style={{ color: "#1e2210" }}>
          DELMON
        </h1>
        <p className="text-sm mb-8" style={{ color: "#6b7560" }}>
          المساعد العقاري الذكي
        </p>

        {status === "loading" && (
          <div>
            <div className="w-8 h-8 border-4 border-t-transparent rounded-full animate-spin mx-auto mb-4" style={{ borderColor: "#7a8a2e", borderTopColor: "transparent" }} />
            <p style={{ color: "#3d4a1a" }}>جاري إلغاء الاشتراك...</p>
          </div>
        )}

        {status === "success" && (
          <div>
            <div className="text-5xl mb-4">✅</div>
            <h2 className="text-xl font-bold mb-2" style={{ color: "#1e2210" }}>
              تم إلغاء الاشتراك
            </h2>
            <p className="text-sm mb-6" style={{ color: "#6b7560" }}>
              تم إلغاء اشتراك <strong>{email}</strong> بنجاح من قائمة تحديثات DELMON العقارية.
            </p>
            <button
              onClick={() => setLocation("/")}
              className="px-6 py-3 rounded-lg text-white font-bold text-sm"
              style={{ background: "#7a8a2e" }}
            >
              العودة للمساعد العقاري
            </button>
          </div>
        )}

        {status === "error" && (
          <div>
            <div className="text-5xl mb-4">⚠️</div>
            <h2 className="text-xl font-bold mb-2" style={{ color: "#1e2210" }}>
              رابط غير صالح
            </h2>
            <p className="text-sm mb-6" style={{ color: "#6b7560" }}>
              الرابط منتهي الصلاحية أو غير صحيح. يمكنك إلغاء الاشتراك مباشرة من التطبيق.
            </p>
            <button
              onClick={() => setLocation("/")}
              className="px-6 py-3 rounded-lg text-white font-bold text-sm"
              style={{ background: "#7a8a2e" }}
            >
              العودة للمساعد العقاري
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
