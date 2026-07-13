/**
 * محرك حسابي حتمي لتحليل القيمة العادلة — server/fairValueCalc.ts
 *
 * لماذا هذا الملف موجود:
 * في النسخة السابقة كان LLM واحد "يكتب" التقرير بأكمله نصاً حراً — بما في ذلك NOI
 * و Cap Rate والقيمة النهائية — وهذا يعني أن الأرقام قد تتضارب بين قسم وآخر لأن
 * النموذج لا "يُنفّذ" معادلة، بل "يُقلّد" شكل تقرير مالي.
 *
 * هنا: كل رقم في التقرير (NOI، القيمة بالمناهج الثلاثة، القيمة المرجّحة، المؤشرات،
 * مقارنة السعر المطلوب) يُحسب بمعادلة TypeScript ثابتة وقابلة للاختبار. الـ LLM
 * يُستخدم لاحقاً فقط لصياغة السرد النوعي (الملخص التنفيذي، عوامل التأثير، التوصية)
 * حول أرقام محسوبة مسبقاً يُمنع عليه تغييرها.
 */

export interface FairValueCalcInput {
  projectType: "commercial" | "residential" | "mixed" | "hotel" | "office" | "retail";
  totalArea: number;
  leasableArea?: number;
  currentOccupancy?: number; // %
  annualRevenue?: number;
  annualExpenses?: number;
  askingPrice?: number;
  landCost?: number;
  constructionCost?: number;
  licensingCost?: number;
  developerMargin?: number; // % — افتراضي 20
}

export interface MarketAssumptionsLike {
  pricePerSqmLow: number;
  pricePerSqmMid: number;
  pricePerSqmHigh: number;
  capRatePercent: number;
  expenseRatioPercent: number;
  dataConfidence: "عالي" | "متوسط" | "محدود";
  confidenceReason: string;
  sourceLabel: string;
}

export interface ApproachResult {
  low: number;
  mid: number;
  high: number;
}

export interface FairValueCalcResult {
  noi: number;
  effectiveArea: number;
  usedActualFinancials: boolean;
  incomeApproach: ApproachResult;
  costApproach: { totalBeforeMargin: number; totalWithMargin: number; usedActualCosts: boolean };
  comparisonApproach: ApproachResult;
  weighted: ApproachResult;
  weights: { income: number; comparison: number; cost: number };
  indicators: {
    pricePerSqmWeighted: number;
    capRatePercent: number;
    netYieldPercent: number;
    paybackYears: number;
  };
  askingPriceComparison?: {
    askingPrice: number;
    gapAmount: number;
    gapPercent: number;
    verdict: "عادل" | "مبالغ فيه" | "أقل من السوق";
  };
}

const WEIGHTS = { income: 0.5, comparison: 0.3, cost: 0.2 } as const;
const ASKING_PRICE_FAIR_BAND_PERCENT = 10; // ±10% يُعتبر "عادل" — حد قابل للتعديل لاحقاً
const CAP_RATE_SENSITIVITY_POINTS = 0.5; // نطاق تحسّس ±0.5 نقطة حول Cap Rate المرجّح

export function computeFairValue(
  input: FairValueCalcInput,
  assumptions: MarketAssumptionsLike
): FairValueCalcResult {
  const effectiveArea = input.leasableArea ?? input.totalArea;
  const occupancy = clampPercent(input.currentOccupancy ?? 90);

  // ── منهج الدخل ────────────────────────────────────────────────────────
  let noi: number;
  let usedActualFinancials = false;

  if (input.annualRevenue !== undefined) {
    const expenses =
      input.annualExpenses !== undefined
        ? input.annualExpenses
        : input.annualRevenue * (assumptions.expenseRatioPercent / 100);
    noi = input.annualRevenue - expenses;
    usedActualFinancials = true;
  } else {
    const estimatedRevenue = effectiveArea * assumptions.pricePerSqmMid * (occupancy / 100);
    noi = estimatedRevenue * (1 - assumptions.expenseRatioPercent / 100);
  }

  const capRateMid = assumptions.capRatePercent;
  const capRateLowBound = Math.max(capRateMid - CAP_RATE_SENSITIVITY_POINTS, 0.5); // كلما قلّ Cap Rate ارتفعت القيمة
  const capRateHighBound = capRateMid + CAP_RATE_SENSITIVITY_POINTS;

  const incomeApproach: ApproachResult = {
    // Cap Rate أعلى → قيمة أدنى، والعكس صحيح
    low: round(noi / (capRateHighBound / 100)),
    mid: round(noi / (capRateMid / 100)),
    high: round(noi / (capRateLowBound / 100)),
  };

  // ── منهج التكلفة ──────────────────────────────────────────────────────
  const margin = (input.developerMargin ?? 20) / 100;
  const hasActualCosts =
    input.landCost !== undefined || input.constructionCost !== undefined || input.licensingCost !== undefined;

  let totalBeforeMargin: number;
  if (hasActualCosts) {
    totalBeforeMargin = (input.landCost ?? 0) + (input.constructionCost ?? 0) + (input.licensingCost ?? 0);
  } else if (assumptions.pricePerSqmMid > 0) {
    // تقدير خشن عند غياب تكاليف فعلية: القيمة الرأسمالية التقديرية للأرض والبناء ≈
    // سعر المتر الإيجاري المرجّح × مضاعف سوقي تقريبي (6×) — تقدير توضيحي وليس تكلفة موثقة
    totalBeforeMargin = input.totalArea * assumptions.pricePerSqmMid * 6;
  } else {
    totalBeforeMargin = 0;
  }
  const totalWithMargin = round(totalBeforeMargin * (1 + margin));

  const costApproach = {
    totalBeforeMargin: round(totalBeforeMargin),
    totalWithMargin,
    usedActualCosts: hasActualCosts,
  };

  // ── منهج المقارنة السوقية ────────────────────────────────────────────
  const comparisonApproach: ApproachResult = {
    low: round(effectiveArea * assumptions.pricePerSqmLow),
    mid: round(effectiveArea * assumptions.pricePerSqmMid),
    high: round(effectiveArea * assumptions.pricePerSqmHigh),
  };

  // ── القيمة العادلة المرجّحة (دخل 50% + مقارنة 30% + تكلفة 20%) ────────
  const weighted: ApproachResult = {
    low: round(
      incomeApproach.low * WEIGHTS.income +
        comparisonApproach.low * WEIGHTS.comparison +
        costApproach.totalWithMargin * WEIGHTS.cost
    ),
    mid: round(
      incomeApproach.mid * WEIGHTS.income +
        comparisonApproach.mid * WEIGHTS.comparison +
        costApproach.totalWithMargin * WEIGHTS.cost
    ),
    high: round(
      incomeApproach.high * WEIGHTS.income +
        comparisonApproach.high * WEIGHTS.comparison +
        costApproach.totalWithMargin * WEIGHTS.cost
    ),
  };

  const indicators = {
    pricePerSqmWeighted: weighted.mid > 0 ? round(weighted.mid / effectiveArea) : 0,
    capRatePercent: capRateMid,
    netYieldPercent: weighted.mid > 0 ? round((noi / weighted.mid) * 100, 2) : 0,
    paybackYears: noi > 0 && weighted.mid > 0 ? round(weighted.mid / noi, 1) : 0,
  };

  let askingPriceComparison: FairValueCalcResult["askingPriceComparison"];
  if (input.askingPrice !== undefined && weighted.mid > 0) {
    const gapAmount = round(input.askingPrice - weighted.mid);
    const gapPercent = round((gapAmount / weighted.mid) * 100, 1);
    const verdict: "عادل" | "مبالغ فيه" | "أقل من السوق" =
      Math.abs(gapPercent) <= ASKING_PRICE_FAIR_BAND_PERCENT
        ? "عادل"
        : gapPercent > 0
        ? "مبالغ فيه"
        : "أقل من السوق";
    askingPriceComparison = { askingPrice: input.askingPrice, gapAmount, gapPercent, verdict };
  }

  return {
    noi: round(noi),
    effectiveArea,
    usedActualFinancials,
    incomeApproach,
    costApproach,
    comparisonApproach,
    weighted,
    weights: WEIGHTS,
    indicators,
    askingPriceComparison,
  };
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function round(value: number, decimals = 0): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function formatSAR(value: number): string {
  return Math.round(value).toLocaleString("ar-SA");
}
