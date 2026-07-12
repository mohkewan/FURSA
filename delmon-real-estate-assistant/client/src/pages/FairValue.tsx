import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link } from "wouter";

const PROJECT_TYPES = [
  { value: "commercial", label: "🏬 تجاري (مول / مركز تسوق)" },
  { value: "residential", label: "🏠 سكني (شقق / فلل)" },
  { value: "mixed", label: "🏙️ متعدد الاستخدامات" },
  { value: "hotel", label: "🏨 فندقي / ضيافة" },
  { value: "office", label: "🏢 مكاتب إدارية" },
  { value: "retail", label: "🛍️ تجزئة / معارض" },
];

function DelmonLogo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 60 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M30 4 C8 14, 3 32, 8 52 C13 68, 24 74, 30 77 C36 74, 47 68, 52 52 C57 32, 52 14, 30 4Z" fill="#7a8a2e" />
      <path d="M30 12 C14 20, 10 34, 14 50 C18 62, 26 68, 30 70 C34 68, 42 62, 46 50 C50 34, 46 20, 30 12Z" fill="#a0b040" opacity="0.5" />
      <text x="50%" y="52%" dominantBaseline="middle" textAnchor="middle" fontSize="24" fontWeight="800" fill="white" fontFamily="Tajawal, Cairo, serif">د</text>
    </svg>
  );
}

interface FormData {
  projectName: string;
  projectType: "commercial" | "residential" | "mixed" | "hotel" | "office" | "retail";
  location: string;
  totalArea: string;
  leasableArea: string;
  floors: string;
  yearBuilt: string;
  currentOccupancy: string;
  annualRevenue: string;
  annualExpenses: string;
  askingPrice: string;
  // Cost Approach
  landCost: string;
  constructionCost: string;
  licensingCost: string;
  developerMargin: string;
  additionalNotes: string;
}

const INITIAL_FORM: FormData = {
  projectName: "",
  projectType: "commercial",
  location: "",
  totalArea: "",
  leasableArea: "",
  floors: "",
  yearBuilt: "",
  currentOccupancy: "",
  annualRevenue: "",
  annualExpenses: "",
  askingPrice: "",
  landCost: "",
  constructionCost: "",
  licensingCost: "",
  developerMargin: "20",
  additionalNotes: "",
};

export default function FairValue() {
  const [form, setForm] = useState<FormData>(INITIAL_FORM);
  const [analysis, setAnalysis] = useState<string>("");
  const [projectName, setProjectName] = useState<string>("");

  const analyzeMut = trpc.fairValue.analyze.useMutation({
    onSuccess: (data) => {
      setAnalysis(typeof data.analysis === "string" ? data.analysis : "");
      setProjectName(data.projectName);
      toast.success("تم إنجاز تحليل القيمة العادلة بنجاح");
      // Scroll to results
      setTimeout(() => {
        document.getElementById("analysis-result")?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    },
    onError: (err) => {
      toast.error("حدث خطأ أثناء التحليل: " + err.message);
    },
  });

  const handleChange = (field: keyof FormData, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.projectName || !form.location || !form.totalArea) {
      toast.error("يرجى ملء الحقول الإلزامية: اسم المشروع، الموقع، والمساحة الإجمالية");
      return;
    }
    analyzeMut.mutate({
      projectName: form.projectName,
      projectType: form.projectType,
      location: form.location,
      totalArea: parseFloat(form.totalArea),
      leasableArea: form.leasableArea ? parseFloat(form.leasableArea) : undefined,
      floors: form.floors ? parseInt(form.floors) : undefined,
      yearBuilt: form.yearBuilt ? parseInt(form.yearBuilt) : undefined,
      currentOccupancy: form.currentOccupancy ? parseFloat(form.currentOccupancy) : undefined,
      annualRevenue: form.annualRevenue ? parseFloat(form.annualRevenue) : undefined,
      annualExpenses: form.annualExpenses ? parseFloat(form.annualExpenses) : undefined,
      askingPrice: form.askingPrice ? parseFloat(form.askingPrice) : undefined,
      landCost: form.landCost ? parseFloat(form.landCost) : undefined,
      constructionCost: form.constructionCost ? parseFloat(form.constructionCost) : undefined,
      licensingCost: form.licensingCost ? parseFloat(form.licensingCost) : undefined,
      developerMargin: form.developerMargin ? parseFloat(form.developerMargin) : undefined,
      additionalNotes: form.additionalNotes || undefined,
    });
  };

  const resetForm = () => {
    setForm(INITIAL_FORM);
    setAnalysis("");
    setProjectName("");
  };

  return (
    <div className="min-h-screen" style={{ fontFamily: "'Tajawal', 'Cairo', sans-serif", direction: "rtl", background: "#f8f7f2" }}>
      {/* Header */}
      <header className="flex items-center gap-3 px-4 py-3 border-b shadow-sm" style={{ background: "white", borderColor: "#d4d9b8" }}>
        <Link href="/">
          <button className="p-2 rounded-lg transition-all hover:bg-gray-100" style={{ color: "#7a8a2e" }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
        </Link>
        <DelmonLogo size={32} />
        <div>
          <div className="font-bold text-sm" style={{ color: "#1e2210" }}>تحليل القيمة العادلة</div>
          <div className="text-xs" style={{ color: "#7a8a2e" }}>DELMON — تقييم المشاريع العقارية</div>
        </div>
        <div className="flex-1" />
        <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium" style={{ background: "#f0f2e4", color: "#556020" }}>
          <span className="w-2 h-2 rounded-full" style={{ background: "#7a8a2e" }}></span>
          Fair Value Analysis
        </div>
      </header>
      <div className="h-1" style={{ background: "linear-gradient(90deg, #7a9cbf 0%, #a8c4e0 40%, #a0b040 100%)" }} />

      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Page Title */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold mb-4" style={{ background: "#f0f2e4", color: "#556020", border: "1px solid #d4d9b8" }}>
            <img src="/manus-storage/sar_symbol_ea618ef5.png" alt="ريال" className="w-4 h-4 object-contain inline-block" style={{ filter: "invert(30%) sepia(50%) saturate(400%) hue-rotate(50deg)", marginLeft: "6px" }} />أداة تحليل القيمة العادلة
          </div>
          <h1 className="text-2xl font-bold mb-2" style={{ color: "#1e2210" }}>
            تحليل القيمة العادلة للمشاريع العقارية
          </h1>
          <p className="text-sm max-w-xl mx-auto" style={{ color: "#6b7560" }}>
            أدخل بيانات مشروعك العقاري وسيقوم DELMON بتحليل القيمة العادلة وفق منهجيات التقييم المعتمدة (RICS / IVSC / هيئة المقيمين السعوديين)
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit}>
          <div className="rounded-2xl border overflow-hidden mb-6" style={{ background: "white", borderColor: "#d4d9b8" }}>
            {/* Section: Basic Info */}
            <div className="px-6 py-4 border-b" style={{ background: "#f0f2e4", borderColor: "#d4d9b8" }}>
              <h2 className="font-bold text-sm" style={{ color: "#1e2210" }}>📋 البيانات الأساسية <span className="text-red-500">*</span></h2>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Project Name */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  اسم المشروع <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.projectName}
                  onChange={e => handleChange("projectName", e.target.value)}
                  placeholder="مثال: مول دلمون التجاري — خميس مشيط"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none transition-all"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                  required
                />
              </div>

              {/* Project Type */}
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  نوع المشروع <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.projectType}
                  onChange={e => handleChange("projectType", e.target.value as any)}
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                >
                  {PROJECT_TYPES.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>

              {/* Location */}
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  الموقع / المنطقة <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.location}
                  onChange={e => handleChange("location", e.target.value)}
                  placeholder="مثال: خميس مشيط — حي النزهة"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                  required
                />
              </div>
            </div>

            {/* Section: Physical Data */}
            <div className="px-6 py-4 border-t border-b" style={{ background: "#f0f2e4", borderColor: "#d4d9b8" }}>
              <h2 className="font-bold text-sm" style={{ color: "#1e2210" }}>📐 البيانات المادية</h2>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  المساحة الإجمالية (م²) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  value={form.totalArea}
                  onChange={e => handleChange("totalArea", e.target.value)}
                  placeholder="مثال: 5000"
                  min="1"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  المساحة القابلة للإيجار GLA (م²)
                </label>
                <input
                  type="number"
                  value={form.leasableArea}
                  onChange={e => handleChange("leasableArea", e.target.value)}
                  placeholder="مثال: 4200"
                  min="1"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  عدد الطوابق
                </label>
                <input
                  type="number"
                  value={form.floors}
                  onChange={e => handleChange("floors", e.target.value)}
                  placeholder="مثال: 3"
                  min="1"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  سنة الإنشاء
                </label>
                <input
                  type="number"
                  value={form.yearBuilt}
                  onChange={e => handleChange("yearBuilt", e.target.value)}
                  placeholder="مثال: 2018"
                  min="1950"
                  max={new Date().getFullYear()}
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  نسبة الإشغال الحالية (%)
                </label>
                <input
                  type="number"
                  value={form.currentOccupancy}
                  onChange={e => handleChange("currentOccupancy", e.target.value)}
                  placeholder="مثال: 85"
                  min="0"
                  max="100"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
            </div>

            {/* Section: Financial Data */}
            <div className="px-6 py-4 border-t border-b" style={{ background: "#f0f2e4", borderColor: "#d4d9b8" }}>
              <h2 className="font-bold text-sm flex items-center gap-1.5" style={{ color: "#1e2210" }}><img src="/manus-storage/sar_symbol_ea618ef5.png" alt="ريال" className="w-4 h-4 object-contain" style={{ filter: "invert(30%) sepia(50%) saturate(400%) hue-rotate(50deg)" }} />البيانات المالية (ريال سعودي)</h2>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  الإيرادات السنوية الحالية (ريال)
                </label>
                <input
                  type="number"
                  value={form.annualRevenue}
                  onChange={e => handleChange("annualRevenue", e.target.value)}
                  placeholder="مثال: 1500000"
                  min="0"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  المصروفات التشغيلية السنوية (ريال)
                </label>
                <input
                  type="number"
                  value={form.annualExpenses}
                  onChange={e => handleChange("annualExpenses", e.target.value)}
                  placeholder="مثال: 350000"
                  min="0"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  السعر المطلوب (ريال) — إن وُجد
                </label>
                <input
                  type="number"
                  value={form.askingPrice}
                  onChange={e => handleChange("askingPrice", e.target.value)}
                  placeholder="مثال: 12000000"
                  min="0"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
            </div>

            {/* Section: Cost Approach */}
            <div className="px-6 py-4 border-t border-b" style={{ background: "#f0f2e4", borderColor: "#d4d9b8" }}>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-sm" style={{ color: "#1e2210" }}>🏗️ بيانات منهج التكلفة</h2>
                <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: "#e8f0e0", color: "#556020" }}>Cost Approach</span>
              </div>
              <p className="text-xs mt-1" style={{ color: "#6b7560" }}>أدخل تكاليف التطوير الفعلية لتفعيل منهج التكلفة بدقة — يُغني عن التقديرات السوقية</p>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Land Cost */}
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  تكلفة الأرض (ريال)
                </label>
                <input
                  type="number"
                  value={form.landCost}
                  onChange={e => handleChange("landCost", e.target.value)}
                  placeholder="مثال: 3000000"
                  min="0"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none transition-all"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
              {/* Construction Cost */}
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  تكلفة الإنشاء والبناء (ريال)
                </label>
                <input
                  type="number"
                  value={form.constructionCost}
                  onChange={e => handleChange("constructionCost", e.target.value)}
                  placeholder="مثال: 8000000"
                  min="0"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none transition-all"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
              {/* Licensing Cost */}
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  تكاليف التراخيص والتصميم (ريال)
                </label>
                <input
                  type="number"
                  value={form.licensingCost}
                  onChange={e => handleChange("licensingCost", e.target.value)}
                  placeholder="مثال: 500000"
                  min="0"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none transition-all"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
              {/* Developer Margin */}
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "#3d4a1a" }}>
                  هامش المطور المستهدف (%)
                  <span className="mr-1 font-normal" style={{ color: "#7a8a2e" }}>— افتراضي 20%</span>
                </label>
                <input
                  type="number"
                  value={form.developerMargin}
                  onChange={e => handleChange("developerMargin", e.target.value)}
                  placeholder="20"
                  min="0"
                  max="100"
                  step="1"
                  className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none transition-all"
                  style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
                />
              </div>
              {/* Auto-calculated total */}
              {(form.landCost || form.constructionCost || form.licensingCost) && (
                <div className="sm:col-span-2 rounded-xl p-4" style={{ background: "#f0f2e4", border: "1px solid #d4d9b8" }}>
                  <div className="text-xs font-semibold mb-2" style={{ color: "#3d4a1a" }}>📊 ملخص تكاليف التطوير</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {[
                      { label: "تكلفة الأرض", value: parseFloat(form.landCost || "0") },
                      { label: "تكلفة الإنشاء", value: parseFloat(form.constructionCost || "0") },
                      { label: "التراخيص والتصميم", value: parseFloat(form.licensingCost || "0") },
                    ].map(item => (
                      <div key={item.label} className="text-center">
                        <div style={{ color: "#6b7560" }}>{item.label}</div>
                        <div className="font-bold" style={{ color: "#1e2210" }}>{item.value.toLocaleString("ar-SA")} ر</div>
                      </div>
                    ))}
                    <div className="text-center">
                      <div style={{ color: "#6b7560" }}>الإجمالي قبل الهامش</div>
                      <div className="font-bold" style={{ color: "#7a8a2e" }}>
                        {(parseFloat(form.landCost || "0") + parseFloat(form.constructionCost || "0") + parseFloat(form.licensingCost || "0")).toLocaleString("ar-SA")} ر
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 pt-2 border-t text-xs font-bold text-center" style={{ borderColor: "#d4d9b8", color: "#1e2210" }}>
                    إجمالي التكلفة مع هامش {form.developerMargin || 20}% = {((parseFloat(form.landCost || "0") + parseFloat(form.constructionCost || "0") + parseFloat(form.licensingCost || "0")) * (1 + (parseFloat(form.developerMargin || "20")) / 100)).toLocaleString("ar-SA", { maximumFractionDigits: 0 })} ريال
                  </div>
                </div>
              )}
            </div>

            {/* Section: Notes */}
            <div className="px-6 py-4 border-t border-b" style={{ background: "#f0f2e4", borderColor: "#d4d9b8" }}>
              <h2 className="font-bold text-sm" style={{ color: "#1e2210" }}>📝 ملاحظات إضافية</h2>
            </div>
            <div className="p-6">
              <textarea
                value={form.additionalNotes}
                onChange={e => handleChange("additionalNotes", e.target.value)}
                placeholder="أي معلومات إضافية تساعد في التقييم: مثل وجود عقود إيجار سارية، تجديدات حديثة، موقع على طريق رئيسي، منافسة قريبة، خطط تطوير مستقبلية..."
                rows={3}
                className="w-full px-4 py-3 rounded-xl border text-sm outline-none resize-none"
                style={{ borderColor: "#d4d9b8", background: "#f8f7f2", color: "#1e2210", fontFamily: "'Tajawal', sans-serif" }}
              />
            </div>
          </div>

          {/* Submit */}
          <div className="flex gap-3 justify-center mb-8">
            <button
              type="submit"
              disabled={analyzeMut.isPending}
              className="flex items-center gap-2 px-8 py-3 rounded-xl font-bold text-sm transition-all duration-150 active:scale-95 disabled:opacity-60"
              style={{ background: "#7a8a2e", color: "white" }}
            >
              {analyzeMut.isPending ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  جاري التحليل...
                </>
              ) : (
                <>
                  💰 تحليل القيمة العادلة
                </>
              )}
            </button>
            {(analysis || analyzeMut.isPending) && (
              <button
                type="button"
                onClick={resetForm}
                className="px-6 py-3 rounded-xl font-semibold text-sm border transition-all duration-150 active:scale-95"
                style={{ borderColor: "#d4d9b8", color: "#6b7560", background: "white" }}
              >
                تحليل مشروع جديد
              </button>
            )}
          </div>
        </form>

        {/* Analysis Result */}
        {analyzeMut.isPending && (
          <div className="rounded-2xl border p-8 text-center" style={{ background: "white", borderColor: "#d4d9b8" }}>
            <div className="w-12 h-12 border-4 border-t-transparent rounded-full animate-spin mx-auto mb-4" style={{ borderColor: "#d4d9b8", borderTopColor: "#7a8a2e" }} />
            <p className="font-semibold" style={{ color: "#1e2210" }}>جاري تحليل القيمة العادلة...</p>
            <p className="text-xs mt-1" style={{ color: "#6b7560" }}>يتم تطبيق منهجيات RICS وIVSC والهيئة السعودية للمقيمين المعتمدين</p>
          </div>
        )}

        {analysis && !analyzeMut.isPending && (
          <div id="analysis-result" className="rounded-2xl border overflow-hidden" style={{ background: "white", borderColor: "#d4d9b8" }}>
            {/* Result Header */}
            <div className="px-6 py-4 flex items-center gap-3" style={{ background: "linear-gradient(135deg, #1e2210, #2d3415)" }}>
              <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-white" style={{ background: "#7a8a2e" }}>د</div>
              <div>
                <div className="font-bold text-white text-sm">تقرير القيمة العادلة</div>
                <div className="text-xs" style={{ color: "#a0b040" }}>{projectName}</div>
              </div>
              <div className="flex-1" />
              <div className="text-xs px-3 py-1 rounded-full" style={{ background: "rgba(122,138,46,0.3)", color: "#a0b040" }}>
                {new Date().toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" })}
              </div>
            </div>

            {/* Data Freshness Badge */}
            <div className="px-6 py-2 flex flex-wrap items-center gap-3 text-xs" style={{ background: "#f0f7ff", borderBottom: "1px solid #bfdbfe" }}>
              <span className="flex items-center gap-1.5" style={{ color: "#1e40af" }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                <strong>بيانات تاريخية موثقة حتى:</strong> مطلع 2025
              </span>
              <span className="flex items-center gap-1.5" style={{ color: "#7c3aed" }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                <strong>توقعات 2025–2026:</strong> تقديرات استشرافية مبنية على نماذج تحليلية
              </span>
            </div>

            {/* Disclaimer */}
            <div className="px-6 py-3 text-xs" style={{ background: "#fffbeb", borderBottom: "1px solid #fde68a", color: "#92400e" }}>
              ⚠️ <strong>تنبيه:</strong> هذا التحليل استرشادي يستند إلى البيانات المُدخلة ومعطيات السوق المتاحة. لا يُغني عن تقرير تقييم رسمي معتمد من مقيّم معتمد لدى الهيئة السعودية للمقيمين المعتمدين (تقييم).
            </div>

            {/* Analysis Content */}
            <div className="p-6">
              <div className="markdown-content analysis-markdown">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{analysis}</ReactMarkdown>
              </div>
            </div>

            {/* Actions */}
            <div className="px-6 py-4 border-t flex gap-3 flex-wrap" style={{ borderColor: "#d4d9b8", background: "#f8f7f2" }}>
              <button
                onClick={() => {
                  const text = `تقرير القيمة العادلة — ${projectName}\n\n${analysis}`;
                  navigator.clipboard.writeText(text);
                  toast.success("تم نسخ التقرير إلى الحافظة");
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-all active:scale-95"
                style={{ borderColor: "#d4d9b8", color: "#556020", background: "white" }}
              >
                📋 نسخ التقرير
              </button>
              <button
                onClick={() => {
                  const printWindow = window.open("", "_blank");
                  if (printWindow) {
                    printWindow.document.write(`<html dir="rtl"><head><title>تقرير القيمة العادلة — ${projectName}</title><style>body{font-family:'Tajawal',sans-serif;direction:rtl;padding:40px;max-width:800px;margin:0 auto;}table{border-collapse:collapse;width:100%;}td,th{border:1px solid #ccc;padding:8px;text-align:right;}h1,h2,h3{color:#1e2210;}h2{border-right:4px solid #7a8a2e;padding-right:12px;}</style></head><body><h1>تقرير القيمة العادلة</h1><h2>${projectName}</h2><pre style="white-space:pre-wrap;font-family:inherit;">${analysis}</pre></body></html>`);
                    printWindow.document.close();
                    printWindow.print();
                  }
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-all active:scale-95"
                style={{ borderColor: "#d4d9b8", color: "#556020", background: "white" }}
              >
                🖨️ طباعة التقرير
              </button>
              <Link href="/">
                <button
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all active:scale-95"
                  style={{ background: "#7a8a2e", color: "white" }}
                >
                  💬 متابعة في المحادثة
                </button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
