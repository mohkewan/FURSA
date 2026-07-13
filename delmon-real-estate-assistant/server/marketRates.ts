/**
 * جدول معدلات السوق المرجعية — مصدر حتمي وثابت (لا LLM)
 * مأخوذ حرفياً من نطاقات الأسعار المعتمدة في buildSystemPrompt() (routers.ts)
 * بحيث لا يُعاد اختراع أرقام مختلفة بين المحادثة العادية وأداة القيمة العادلة.
 *
 * عند عدم وجود تطابق لمدينة/حي معروف: نُرجع null، والمستدعي (routers.ts)
 * يتعامل مع الحالة عبر تقدير احتياطي صريح منخفض الثقة — تطبيقاً للقاعدة رقم 1 و5
 * في "قواعد سلوك المساعد" (لا تسعير لحي غير مؤكد الوجود دون تنبيه بارز).
 */

import type { FairValueCalcInput } from "./fairValueCalc";

export interface MarketAssumptions {
  pricePerSqmLow: number;
  pricePerSqmMid: number;
  pricePerSqmHigh: number;
  capRatePercent: number;
  expenseRatioPercent: number;
  dataConfidence: "عالي" | "متوسط" | "محدود";
  confidenceReason: string;
  sourceLabel: string;
}

type ProjectType = FairValueCalcInput["projectType"];

interface RateEntry {
  cityPattern: RegExp;
  neighborhoodPattern?: RegExp; // إن وُجد، يرفع مستوى الثقة لـ "عالي"
  categories: ProjectType[];
  pricePerSqmLow: number;
  pricePerSqmHigh: number;
  capRatePercent: number;
  sourceLabel: string;
}

// نفس النطاقات المنطقية الواردة في system prompt — قسم "ضوابط التسعير والمصادر"
const RATE_TABLE: RateEntry[] = [
  // ─── الرياض — مكاتب ───────────────────────────────────────────────
  {
    cityPattern: /الرياض|riyadh/i,
    neighborhoodPattern: /العليا|الروابي|الملقا/i,
    categories: ["office", "mixed"],
    pricePerSqmLow: 800,
    pricePerSqmHigh: 1400,
    capRatePercent: 7.5,
    sourceLabel: "نطاق مرجعي — الرياض / مكاتب فئة A",
  },
  {
    cityPattern: /الرياض|riyadh/i,
    neighborhoodPattern: /المركزية|السليمانية/i,
    categories: ["office", "mixed"],
    pricePerSqmLow: 600,
    pricePerSqmHigh: 1100,
    capRatePercent: 7.75,
    sourceLabel: "نطاق مرجعي — الرياض / مكاتب A-B",
  },
  {
    cityPattern: /الرياض|riyadh/i,
    categories: ["office", "mixed"],
    pricePerSqmLow: 300,
    pricePerSqmHigh: 600,
    capRatePercent: 8.5,
    sourceLabel: "نطاق مرجعي — الرياض / مكاتب فئة B-C (أحياء عامة)",
  },
  // ─── الرياض — محلات / تجزئة ───────────────────────────────────────
  {
    cityPattern: /الرياض|riyadh/i,
    neighborhoodPattern: /التخصصي|الورود|العليا/i,
    categories: ["retail", "commercial"],
    pricePerSqmLow: 1200,
    pricePerSqmHigh: 3500,
    capRatePercent: 8,
    sourceLabel: "نطاق مرجعي — الرياض / محلات رئيسية",
  },
  {
    cityPattern: /الرياض|riyadh/i,
    neighborhoodPattern: /الملقا|الروابي|المركزية/i,
    categories: ["retail", "commercial"],
    pricePerSqmLow: 800,
    pricePerSqmHigh: 2000,
    capRatePercent: 8.25,
    sourceLabel: "نطاق مرجعي — الرياض / محلات",
  },
  {
    cityPattern: /الرياض|riyadh/i,
    categories: ["retail", "commercial"],
    pricePerSqmLow: 400,
    pricePerSqmHigh: 1200,
    capRatePercent: 8.75,
    sourceLabel: "نطاق مرجعي — الرياض / محلات (أحياء عامة)",
  },
  // ─── جازان ─────────────────────────────────────────────────────────
  {
    cityPattern: /جازان|jazan/i,
    neighborhoodPattern: /مركز|تجاري/i,
    categories: ["office", "mixed", "retail", "commercial"],
    pricePerSqmLow: 200,
    pricePerSqmHigh: 500,
    capRatePercent: 9,
    sourceLabel: "نطاق مرجعي — جازان / مركز المدينة",
  },
  {
    cityPattern: /جازان|jazan/i,
    categories: ["office", "mixed", "retail", "commercial"],
    pricePerSqmLow: 100,
    pricePerSqmHigh: 300,
    capRatePercent: 9.5,
    sourceLabel: "نطاق مرجعي — جازان / أحياء سكنية-تجارية",
  },
  // ─── خميس مشيط / أبها ─────────────────────────────────────────────
  {
    cityPattern: /خميس مشيط|أبها|khamis|abha/i,
    neighborhoodPattern: /مركز|تجاري/i,
    categories: ["office", "mixed", "retail", "commercial"],
    pricePerSqmLow: 250,
    pricePerSqmHigh: 600,
    capRatePercent: 8.75,
    sourceLabel: "نطاق مرجعي — خميس مشيط / أبها / مركز المدينة",
  },
  {
    cityPattern: /خميس مشيط|أبها|khamis|abha/i,
    categories: ["office", "mixed", "retail", "commercial"],
    pricePerSqmLow: 120,
    pricePerSqmHigh: 350,
    capRatePercent: 9.25,
    sourceLabel: "نطاق مرجعي — خميس مشيط / أبها / أحياء عامة",
  },
];

// معدلات رسملة افتراضية بحسب نوع النشاط عند غياب أي تطابق جغرافي — بنية عامة للسوق السعودي
const DEFAULT_CAP_RATE_BY_TYPE: Record<ProjectType, number> = {
  commercial: 8.5,
  retail: 8.5,
  office: 8,
  mixed: 8.25,
  hotel: 9.5,
  residential: 6.5,
};

/**
 * يحاول مطابقة الموقع + نوع المشروع مع الجدول المرجعي الثابت.
 * يُرجع null إذا لم يوجد أي تطابق مدينة — عندها على المستدعي استخدام تقدير احتياطي محدود الثقة.
 */
export function matchStaticMarketRate(location: string, projectType: ProjectType): MarketAssumptions | null {
  const candidates = RATE_TABLE.filter(
    (e) => e.cityPattern.test(location) && e.categories.includes(projectType)
  );
  if (candidates.length === 0) return null;

  // نفضّل تطابق الحي المحدد (ثقة عالية) على التطابق العام على مستوى المدينة (ثقة متوسطة)
  const withNeighborhood = candidates.find((e) => e.neighborhoodPattern && e.neighborhoodPattern.test(location));
  const chosen = withNeighborhood ?? candidates[0];

  return {
    pricePerSqmLow: chosen.pricePerSqmLow,
    pricePerSqmMid: Math.round((chosen.pricePerSqmLow + chosen.pricePerSqmHigh) / 2),
    pricePerSqmHigh: chosen.pricePerSqmHigh,
    capRatePercent: chosen.capRatePercent,
    expenseRatioPercent: 25,
    dataConfidence: withNeighborhood ? "عالي" : "متوسط",
    confidenceReason: withNeighborhood
      ? "تطابق مباشر مع حي معروف ضمن نطاقات دلمون المرجعية"
      : "تطابق على مستوى المدينة فقط — لا يوجد تحديد حي دقيق",
    sourceLabel: chosen.sourceLabel,
  };
}

/** تقدير احتياطي عام عندما لا توجد مدينة معروفة في الجدول إطلاقاً — يُستخدم فقط كملاذ أخير مع تنبيه بارز */
export function buildFallbackAssumptions(projectType: ProjectType): MarketAssumptions {
  const capRate = DEFAULT_CAP_RATE_BY_TYPE[projectType];
  return {
    pricePerSqmLow: 0,
    pricePerSqmMid: 0,
    pricePerSqmHigh: 0,
    capRatePercent: capRate,
    expenseRatioPercent: 25,
    dataConfidence: "محدود",
    confidenceReason:
      "الموقع المُدخل غير موجود ضمن نطاقات دلمون المرجعية الحالية (الرياض / جازان / خميس مشيط / أبها) — يلزم توثيق ميداني قبل الاعتماد على أي رقم",
    sourceLabel: "لا يوجد مصدر مطابق — معدل رسملة عام حسب نوع النشاط فقط",
  };
}
