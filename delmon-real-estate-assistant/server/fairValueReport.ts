/**
 * server/fairValueReport.ts
 * يجمع تقرير القيمة العادلة النهائي: أقسام رقمية محسوبة حتمياً (TS) + أقسام سردية (LLM).
 * القسم الرقمي لا يمر أبداً عبر LLM — فقط يُعرض كنص Markdown جاهز.
 */

import type { FairValueCalcInput, FairValueCalcResult } from "./fairValueCalc";
import { formatSAR } from "./fairValueCalc";
import type { MarketAssumptions } from "./marketRates";

const typeLabels: Record<FairValueCalcInput["projectType"], string> = {
  commercial: "تجاري",
  residential: "سكني",
  mixed: "متعدد الاستخدامات",
  hotel: "فندقي",
  office: "مكاتب إدارية",
  retail: "تجزئة / معارض",
};

/** يبني جدولاً Markdown حتمياً بكل الأرقام — القسم الوحيد "الموثوق حسابياً" في التقرير */
export function buildComputedMarkdownSection(
  input: FairValueCalcInput,
  assumptions: MarketAssumptions,
  result: FairValueCalcResult
): string {
  const lines: string[] = [];
  const today = new Date().toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" });

  lines.push(`⚠️ **البيانات التاريخية محدثة حتى**: مطلع 2025 | **التوقعات الاستشرافية مبنية على نماذج تحليلية**`);
  lines.push("");
  lines.push(
    `📊 **مصدر التقدير**: ${assumptions.sourceLabel} | **نطاق الثقة**: ${assumptions.dataConfidence} | **السبب**: ${assumptions.confidenceReason}`
  );
  lines.push("");

  if (assumptions.dataConfidence === "محدود") {
    lines.push(
      "⚠️ **هذا تقدير تقريبي جداً وغير مبني على بيانات مسجلة لهذا الموقع تحديداً، يُنصح بعدم الاعتماد عليه دون تحقق ميداني.**"
    );
    lines.push("");
  }

  lines.push("### 1. ملخص البيانات");
  lines.push("");
  lines.push("| البند | القيمة |");
  lines.push("|-------|--------|");
  lines.push(`| نوع المشروع | ${typeLabels[input.projectType]} |`);
  lines.push(`| المساحة الإجمالية | ${formatSAR(input.totalArea)} م² |`);
  lines.push(`| المساحة المُعتمدة في الحساب | ${formatSAR(result.effectiveArea)} م² |`);
  lines.push(`| تاريخ التقرير | ${today} |`);
  lines.push("");

  lines.push("### 2. منهج الدخل (Income Approach) — محسوب");
  lines.push("");
  lines.push(
    result.usedActualFinancials
      ? "_تم احتساب NOI من الإيرادات والمصروفات الفعلية المُدخلة._"
      : "_لا توجد بيانات إيراد فعلية — NOI مُقدّر من سعر المتر السوقي المرجّح × المساحة × نسبة الإشغال._"
  );
  lines.push("");
  lines.push("| المؤشر | القيمة |");
  lines.push("|--------|--------|");
  lines.push(`| صافي الدخل التشغيلي (NOI) | ${formatSAR(result.noi)} ريال |`);
  lines.push(`| معدل الرسملة (Cap Rate) المستخدم | ${assumptions.capRatePercent}% |`);
  lines.push(`| القيمة — الحد الأدنى | ${formatSAR(result.incomeApproach.low)} ريال |`);
  lines.push(`| القيمة — المتوسط المرجّح | ${formatSAR(result.incomeApproach.mid)} ريال |`);
  lines.push(`| القيمة — الحد الأعلى | ${formatSAR(result.incomeApproach.high)} ريال |`);
  lines.push("");

  lines.push("### 3. منهج التكلفة (Cost Approach) — محسوب");
  lines.push("");
  if (!result.costApproach.usedActualCosts) {
    lines.push("_تنبيه: لا توجد تكاليف تطوير فعلية مُدخلة — القيمة أدناه تقدير سوقي تقريبي وليست تكلفة موثّقة._");
    lines.push("");
  }
  lines.push("| المؤشر | القيمة |");
  lines.push("|--------|--------|");
  lines.push(`| إجمالي التكلفة قبل الهامش | ${formatSAR(result.costApproach.totalBeforeMargin)} ريال |`);
  lines.push(`| هامش المطور | ${input.developerMargin ?? 20}% |`);
  lines.push(`| إجمالي التكلفة مع الهامش | ${formatSAR(result.costApproach.totalWithMargin)} ريال |`);
  lines.push("");

  lines.push("### 4. منهج المقارنة السوقية (Sales Comparison) — محسوب");
  lines.push("");
  if (assumptions.dataConfidence !== "عالي") {
    lines.push("_تنبيه: هذا الجدول مبني على نطاقات سعرية مرجعية عامة، وليس صفقات موثقة فعلياً لهذا الموقع تحديداً._");
    lines.push("");
  }
  lines.push("| المؤشر | القيمة |");
  lines.push("|--------|--------|");
  lines.push(`| سعر المتر — الحد الأدنى | ${formatSAR(assumptions.pricePerSqmLow)} ريال/م² |`);
  lines.push(`| سعر المتر — المتوسط | ${formatSAR(assumptions.pricePerSqmMid)} ريال/م² |`);
  lines.push(`| سعر المتر — الحد الأعلى | ${formatSAR(assumptions.pricePerSqmHigh)} ريال/م² |`);
  lines.push(`| القيمة — الحد الأدنى | ${formatSAR(result.comparisonApproach.low)} ريال |`);
  lines.push(`| القيمة — المتوسط | ${formatSAR(result.comparisonApproach.mid)} ريال |`);
  lines.push(`| القيمة — الحد الأعلى | ${formatSAR(result.comparisonApproach.high)} ريال |`);
  lines.push("");

  lines.push("### 5. القيمة العادلة المرجّحة النهائية — محسوبة");
  lines.push("");
  lines.push("| المنهج | الوزن | القيمة المقدّرة (متوسط) |");
  lines.push("|--------|-------|----------------|");
  lines.push(`| منهج الدخل | ${result.weights.income * 100}% | ${formatSAR(result.incomeApproach.mid)} ريال |`);
  lines.push(`| منهج المقارنة | ${result.weights.comparison * 100}% | ${formatSAR(result.comparisonApproach.mid)} ريال |`);
  lines.push(`| منهج التكلفة | ${result.weights.cost * 100}% | ${formatSAR(result.costApproach.totalWithMargin)} ريال |`);
  lines.push(`| **القيمة العادلة المرجّحة** | 100% | **${formatSAR(result.weighted.mid)} ريال** |`);
  lines.push("");
  lines.push(
    `نطاق القيمة: ${formatSAR(result.weighted.low)} — ${formatSAR(result.weighted.mid)} — ${formatSAR(result.weighted.high)} ريال (أدنى / مرجّح / أعلى)`
  );
  lines.push("");

  lines.push("### 6. مؤشرات الأداء الرئيسية — محسوبة");
  lines.push("");
  lines.push("| المؤشر | القيمة |");
  lines.push("|--------|--------|");
  lines.push(`| سعر المتر المرجّح | ${formatSAR(result.indicators.pricePerSqmWeighted)} ريال/م² |`);
  lines.push(`| NOI السنوي | ${formatSAR(result.noi)} ريال |`);
  lines.push(`| Cap Rate | ${result.indicators.capRatePercent}% |`);
  lines.push(`| العائد الإيجاري الصافي | ${result.indicators.netYieldPercent}% |`);
  lines.push(`| فترة الاسترداد | ${result.indicators.paybackYears} سنة |`);

  if (result.askingPriceComparison) {
    lines.push("");
    lines.push("### 7. تقييم السعر المطلوب — محسوب");
    lines.push("");
    lines.push("| المؤشر | القيمة |");
    lines.push("|--------|--------|");
    lines.push(`| السعر المطلوب | ${formatSAR(result.askingPriceComparison.askingPrice)} ريال |`);
    lines.push(`| القيمة العادلة المرجّحة | ${formatSAR(result.weighted.mid)} ريال |`);
    lines.push(
      `| الفجوة | ${formatSAR(Math.abs(result.askingPriceComparison.gapAmount))} ريال (${
        result.askingPriceComparison.gapPercent > 0 ? "+" : ""
      }${result.askingPriceComparison.gapPercent}%) |`
    );
    lines.push(`| **الحكم** | **${result.askingPriceComparison.verdict}** |`);
  }

  return lines.join("\n");
}

/**
 * يبني تعليمات صارمة لـ LLM لتوليد السرد النوعي فقط (ملخص تنفيذي، عوامل تأثير، توصية، مخاطر)
 * حول أرقام محسوبة مسبقاً — ممنوع عليه إدخال أو تعديل أي رقم مالي.
 */
export function buildNarrativePrompt(
  input: FairValueCalcInput,
  projectName: string,
  location: string,
  assumptions: MarketAssumptions,
  result: FairValueCalcResult,
  additionalNotes?: string
): string {
  return `أنت خبير تقييم عقاري معتمد. الأرقام التالية **محسوبة مسبقاً ونهائية — ممنوع منعاً باتاً تغييرها أو إعادة حسابها أو ذكر رقم مختلف عنها**:

- القيمة العادلة المرجّحة: ${formatSAR(result.weighted.mid)} ريال (نطاق ${formatSAR(result.weighted.low)} – ${formatSAR(result.weighted.high)})
- NOI السنوي: ${formatSAR(result.noi)} ريال
- Cap Rate المستخدم: ${assumptions.capRatePercent}%
- العائد الإيجاري الصافي: ${result.indicators.netYieldPercent}%
- فترة الاسترداد: ${result.indicators.paybackYears} سنة
- نطاق ثقة البيانات: ${assumptions.dataConfidence} (${assumptions.confidenceReason})
${result.askingPriceComparison ? `- مقارنة السعر المطلوب: الفجوة ${result.askingPriceComparison.gapPercent}% — الحكم: ${result.askingPriceComparison.verdict}` : ""}

## بيانات المشروع
- اسم المشروع: ${projectName}
- الموقع: ${location}
- نوع المشروع: ${typeLabels[input.projectType]}
${additionalNotes ? `- ملاحظات إضافية من المستخدم: ${additionalNotes}` : ""}

## المطلوب — أربعة أقسام سردية فقط، بدون أي جدول أرقام جديد وبدون أي رقم مالي غير الأرقام أعلاه:

### ملخص تنفيذي
فقرة قصيرة (2-3 أسطر) تصف طبيعة المشروع وموقعه ونطاقه.

### عوامل التأثير على القيمة
✅ عوامل الزيادة (2-4 نقاط محددة بالمشروع، لا عبارات عامة فارغة)
❌ عوامل النقصان (2-4 نقاط)

### توصية DELMON
شراء / انتظار / تجنب — مع مبرر مختصر (2-3 أسطر) يستند فقط للأرقام المذكورة أعلاه ونطاق الثقة.

### تحفظات ومخاطر جوهرية
2-4 نقاط عن المخاطر الجوهرية، وبالذات إن كان نطاق الثقة "متوسط" أو "محدود" — نبّه صراحة أن الرقم استرشادي ويتطلب توثيقاً ميدانياً.

اكتب بالعربية، بلا مجاملة، بأسلوب مباشر ومهني. لا تكرر الأرقام في جداول — استخدمها فقط داخل الجمل السردية عند الحاجة.`;
}
