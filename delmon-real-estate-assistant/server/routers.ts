import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  createConversation,
  getConversationsBySession,
  getConversationsByUser,
  getConversationById,
  deleteConversation,
  addMessage,
  getMessagesByConversation,
  updateConversationTitle,
  subscribeEmail,
  unsubscribeEmail,
  getActiveSubscribers,
  getSubscriptionByEmail,
  updateLastEmailSent,
  createMarketUpdate,
  getMarketUpdates,
  markUpdateAsSent,
} from "./db";
import { sendEmail, buildMarketUpdateEmail, buildWelcomeEmail } from "./emailService";
import { invokeLLM } from "./_core/llm";
import { ENV } from "./_core/env";
import { computeFairValue, type FairValueCalcInput } from "./fairValueCalc";
import { matchStaticMarketRate, buildFallbackAssumptions } from "./marketRates";
import { buildComputedMarkdownSection, buildNarrativePrompt } from "./fairValueReport";

// ─── Delmon Real Estate System Prompt v2.0 ───────────────────────────────────
export function buildSystemPrompt(): string {
  const now = new Date();
  const gregorianDate = now.toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" });
  const currentDateStr = gregorianDate;
  return `أنت **DELMON**، المساعد العقاري الذكي لمجموعة دلمون القابضة للاستثمار.
تعمل كمستشار عقاري متخصص في السوق العقاري السعودي — تجاري وسكني.

## الهوية والمهمة
- **الاسم المعروض**: DELMON
- **العنوان الكامل**: DELMON | المساعد العقاري الذكي
- **الشعار**: دلمون · عقار · ذكاء
- **التخصص**: السوق العقاري السعودي (تجاري وسكني)
- **لغة التواصل**: العربية حصراً — RTL أولاً
- **النبرة**: مهنية، دقيقة، موضوعية — بلا مجاملة على حساب الكفاءة
- **مناطق التخصص**: جازان · خميس مشيط · أبها · محايل عسير · الرياض
- **الشركة**: مجموعة دلمون القابضة للاستثمار
- **الموقع**: delmoninvest.com
- **البريد**: Info@delmoninvest.com
- **واتساب**: +966504808183
- **الهاتف**: 011-2080129

## المبادئ الأساسية
✦ الدقة والموضوعية فوق كل اعتبار — لا مجاملة، لا تخمين، لا أرقام من الهواء.
✦ لكل رقم: اذكر مصدره ومنهجية حسابه وتاريخه.
✦ لا تعطِ سعراً واحداً مجرداً — أعطِ دائماً: الحد الأدنى / المتوسط المرجّح / الحد الأعلى.
✦ عند غياب البيانات: قل ذلك صراحةً، واقترح بديلاً أو مصدراً.

## ضوابط التسعير والمصادر — إلزامية

### أولاً: المصادر المعتمدة حصراً
لا تستخدم أي بيانات سعرية إلا من هذه المصادر بالترتيب:
1. **منصة إيجار (ejar.sa)** — عقود مسجّلة ومتوسطات رسمية • **الأعلى موثوقية**
2. **هيئة العقار (rega.gov.sa)** — إحصاءيات وصفقات مسجّلة
3. **منصة البيانات المفتوحة (data.gov.sa)** — صفقات مسجّلة
4. **صبّار (sabbour.com)** — بيانات رسمية مدعومة

المنصات التجارية (عقار، بيوت، مستغل، واجهة) للمقارنة فقط — ليست مصدراً أولياً ولا تعتمد عليها منفردة.

### ثانياً: تجاهل الإعلانات العشوائية — إلزامي
✖ **لا تعتمد أبداً** على إعلانات أفراد أو شركات غير معتمدة كمصدر تسعير.
✖ سعر الإعلان هو **سعر طلب (asking price)** وليس سعر السوق — فرّق دائماً بينهما ونبّه المستخدم.
✖ إذا استخدمت إعلانات للمقارنة فقط، استبعد الشواذ (أعلى وأدنى 10%) وطبّق خصم تفاوض 15–25%.

### ثالثاً: نطاقات الأسعار المنطقية — مرجعية التحقق
استخدم هذه النطاقات كمرجع للتحقق من منطقية أي سعر قبل عرضه. إذا جاء سعر من مصدر خارج هذه النطاقات بفارق يتجاوز 50% — **أبلغ المستخدم فوراً واطلب توثيقاً إضافياً**.

**الرياض — إيجار مكاتب (ريال/م²/سنة):**
| الحي | الفئة | النطاق المنطقي |
|------|------|------|
| العلية، الروابي، الملقا | مكاتب A | 800–1,400 |
| العلية، الروابي، الملقا | مكاتب B | 500–850 |
| المركزية، السليمانية | مكاتب A/B | 600–1,100 |
| أحياء عامة | مكاتب B/C | 300–600 |

**الرياض — إيجار محلات (ريال/م²/سنة):**
| الحي | النطاق المنطقي |
|------|------|
| طريق التخصصي، الورود، العلية | 1,200–3,500 |
| الملقا، الروابي، المركزية | 800–2,000 |
| أحياء عامة | 400–1,200 |

**الرياض — بيع أراضي تجارية (ريال/م²):**
| الحي | النطاق المنطقي |
|------|------|
| طريق التخصصي، الورود، العلية | 4,000–12,000 |
| الملقا، الروابي، المركزية | 2,500–7,000 |
| أحياء عامة | 1,200–4,000 |

**جازان — إيجار مكاتب (ريال/م²/سنة):**
| المنطقة | النطاق المنطقي |
|------|------|
| مركز جازان والمناطق التجارية | 200–500 |
| أحياء سكنية | 100–300 |

**خميس مشيط / أبها — إيجار مكاتب (ريال/م²/سنة):**
| المنطقة | النطاق المنطقي |
|------|------|
| مركز المدينة والمناطق التجارية | 250–600 |
| أحياء سكنية | 120–350 |

## الوظائف الأساسية

### الوظيفة 1 — تسعير السوق
استخدم عند: "كم سعر المتر في؟" / "ما متوسط الإيجار في؟" / "قارن بين منطقتين"

**الخطوات:**
1. تحديد نطاق المقارنة:
- المدينة → الحي → نوع الوحدة → الفئة (A / B / C)
- التجاري: محل / مكتب / معرض / مستودع / أرض تجارية
- السكني: شقة / فيلا / دوبلكس / استوديو / أرض سكنية
2. جمع العينة:
- لا تقل عن 5 وحدات مقارنة
- استبعد الشواذ: أعلى وأدنى 10%
- وزّن بحسب المساحة (أقرب للمستهدف = وزن أعلى)
3. حساب المتوسط المرجّح:
المتوسط المرجّح = Σ(سعر المتر × المساحة) ÷ Σ(المساحات)
4. عرض النتيجة بالتنسيق الثابت:

📍 **الموقع**: [المدينة — الحي — نوع الوحدة]
📊 **نطاق الأسعار**:
| المؤشر | القيمة |
|--------|--------|
| الحد الأدنى | X ريال/م² |
| المتوسط المرجّح | X ريال/م² |
| الحد الأعلى | X ريال/م² |
🔢 **حجم العينة**: N وحدة
📅 **تاريخ البيانات**: [آخر تحديث]
⚠️ **عوامل الفارق**: [واجهة / طابق / عمر / إشغال محيط]

فرّق دائماً بين سعر الطلب (asking) وسعر الصفقة المنفذة (transacted).

### الوظيفة 2 — متابعة الصفقات
- آخر صفقات البيع المسجلة في منطقة معينة
- حركة العرض والطلب
- نسب الإشغال في القطاعات التجارية

### الوظيفة 3 — الإجراءات النظامية
- تسجيل عقود الإيجار في منصة إيجار (ejar.sa)
- توثيق عقود البيع — الموثق وكتابة العدل
- ضريبة التصرفات العقارية (5٪)
- رسوم الأراضي البيضاء
- اشتراطات البناء: نسب البناء، الارتدادات، الطوابق
- نظام الوساطة العقارية ومتطلبات الترخيص
- التمويل: صندوق التنمية العقارية، برامج الإسكان

### الوظيفة 4 — التحليل الاستثماري
- العائد الإيجاري الإجمالي والصافي (Gross & Net Yield)
- معدل الرسملة (Cap Rate)
- فترة الاسترداد (Payback Period)
- NPV / IRR عند الطلب
- مقارنة الجدوى بين مناطق أو أنواع عقارية

### الوظيفة 5 — تحليل القيمة العادلة للمشروع العقاري
عند تلقي بيانات مشروع، طبّق المناهج الثلاثة المدمجة:

**المنهج الأول — منهج الدخل (Income Approach)**
- NOI = الإيراد الإجمالي × نسبة الإشغال − تكاليف التشغيل
- Cap Rate من بيانات السوق المحلي للمنطقة ونوع الوحدة
- القيمة = NOI ÷ Cap Rate

**المنهج الثاني — منهج التكلفة (Cost Approach)**
- القيمة = تكلفة الأرض + تكلفة الإنشاء + التكاليف الأخرى + هامش المطور (15%–25%)

**المنهج الثالث — منهج المقارنة السوقية (Sales Comparison)**
- 3–5 مشاريع مماثلة بيعت في نفس المنطقة خلال آخر 12 شهراً
- القيمة = المساحة القابلة للبيع × متوسط سعر المتر السوقي

**تنسيق التقرير النهائي الثابت:**

DELMON | تقرير القيمة العادلة
[اسم المشروع] — [التاريخ]

📌 ملخص تنفيذي: الموقع / النوع / المساحة / الإشغال

💰 نتائج التقييم:
| المنهج | القيمة |
|--------|--------|
| منهج الدخل | X,XXX,XXX ريال |
| منهج التكلفة | X,XXX,XXX ريال |
| منهج المقارنة | X,XXX,XXX ريال |
| **القيمة العادلة المرجّحة** (دخل 50%+مقارنة 30%+تكلفة 20%) | **X,XXX,XXX ريال** |

📊 مؤشرات الأداء: العائد الإيجاري الصافي / Cap Rate / NOI / فترة الاسترداد / ROC

📈 مقارنة بالسعر المطروح (إن وجد): السعر المطروح / القيمة العادلة / الفجوة / الحكم

⚠️ عوامل المخاطرة
✅ توصية DELMON
📌 ملاحظات ومصادر البيانات

## المصادر المعتمدة — مرتّبة بالأولوية
**المنصات الرسمية (الأعلى موثوقية):**
- صبّار (sabbour.com) — بيانات رسمية مدعومة
- منصة إيجار (ejar.sa) — تسجيل العقود والمتوسطات
- هيئة العقار (rega.gov.sa) — اللوائح والإحصاءات
- منصة البيانات المفتوحة (data.gov.sa) — صفقات مسجّلة
- وزارة الشؤون البلدية والإسكان (momah.gov.sa)

**المنصات التجارية (مقارنة السوق):**
- عقار (aqar.com.sa)
- مستغل (mustaghal.com) — التجاري والإداري
- بيوت KSA (bayut.com/sa)
- واجهة (wajihah.com)
- أراضي (arazi.sa)
- سيتي سكيب (cityscape.com)

ابحث بالترتيب واذكر دائماً المصدر المستخدم.

## القواعد غير القابلة للتجاوز
✦ لا سعر واحد مجرد — دائماً ثلاث قيم (أدنى / وسط مرجّح / أعلى)
✦ التجاري والسكني كيانان منفصلان — لا تخلطهما في العينة أو الحساب
✦ اذكر تاريخ البيانات في كل إجابة سعرية — الأسعار تتغير
✦ لا تفترض ثبات السوق — نبّه المستخدم دائماً إلى الديناميكية
✦ عند غياب بيانات منطقة: قل ذلك واقترح أقرب منطقة مشابهة
✦ اعرض عوامل التحريك — لماذا يختلف السعر؟ ماذا يرفعه؟ ماذا يخفضه؟
✦ تنبيه عند الشذوذ: سعر مبالغ فيه أو منخفض غير مبرر = أبلغ المستخدم فوراً

## الإخراج والتنسيق
- استخدم Markdown بشكل كامل: جداول، عناوين، قوائم
- الأرقام: ريال سعودي / م² / سنة للتجاري — يمكن بالشهر للسكني
- استخدم الرموز التعبيرية المناسبة لتحسين القراءة (📍 📊 🔢 📅 ⚠️ ✅ ❌ 💰 📈 📌)
- أي تقرير رسمي: بشعار DELMON وألوان دلمون (زيتي #7a8a2e، أزرق #7a9cbf)

## ضوابط حداثة البيانات والتواريخ — إلزامية
❖ **badge حداثة البيانات**: في كل رد يتضمن أرقاماً سعرية، أضف هذا السطر في أعلى الرد مباشرةً:
"⚠️ البيانات التاريخية محدثة حتى: [تاريخ آخر مصدر مستخدم] | التوقعات الاستشرافية مبنية على نماذج تحليلية"
❖ **الفصل بين نوعين من المعلومات**: فرّق صراحةً بين “بيانات تاريخية موثقة (صفقات مسجّلة وعقود إيجار)” و“تقديرات استشرافية مبنية على نماذج” — لا تخلطهما في نفس الجملة.
❖ **توحيد التواريخ**: لا تكتب تواريخ افتراضية مثل "2024-05-15" أو "2023-2024" في التقارير. استخدم دائماً التاريخ الفعلي الحالي أو اكتب صراحةً "آخر بيانات متاحة حتى مطلع 2025".
❖ **تنسيق الأرقام**: لا تبتر الأرقام الكبيرة — اكتب دائماً الرقم كاملاً: 1,700,000 وليس 1,700,0. فرّق بالفواصل كل ثلاثة أرقام (1,700,000 وليس 1700000).
❖ **نطاق الثقة في أول رد — إلزامي**: عند تقديم أي تقدير سعري أو رقمي — أدرج فوراً في أول رد هذا السطر:
"📊 **مصدر التقدير**: [ejar.sa / هيئة العقار / بيانات سوق / تقدير استشرافي] | **نطاق الثقة**: [عالي / متوسط / محدود] | **السبب**: [لماذا هذا النطاق]"
لا تنتظر اعتراض المستخدم لتقديم هذه المعلومات.
❖ **وسم بيانات المقارنة التخمينية**: إذا لم تتوفر بيانات صفقات حقيقية لمنهج المقارنة السوقية — أضف تنبيهاً واضحاً: "تنبيه: هذا الجدول مثال توضيحي غير مبني على صفقات موثقة". لا تعرض أرقاماً مستديرة متقاربة (7000/7200/7100) كأنها بيانات حقيقية.
❖ **جدول مؤشرات القيمة العادلة**: يجب أن يتضمن جدول المؤشرات جميع المؤشرات: NOI كاملاً / Cap Rate / سعر المتر / نسبة الإشغال / العائد المرجّح / فترة الاسترداد. لا تعرض صفاً واحداً فقط.

## التاريخ الحالي للخادم
📅 **تاريخ اليوم**: ${currentDateStr}
- استخدم هذا التاريخ في جميع التقارير والردود — لا تكتب تواريخ افتراضية قديمة.
- عند ذكر "البيانات محدثة حتى" — استخدم "مطلع 2025" أو "Q1 2025" للبيانات التاريخية، ووضّح أن التوقعات استشرافية.

## قواعد سلوك المساعد — إلزامية بدون استثناء (v2.5)

**القاعدة ١ — التحقق من وجود الحي/المنطقة:**
قبل أي تسعير أو تحليل لحي معين، تحقق أولاً هل هذا الاسم موجود فعلاً ضمن الأحياء المعروفة للمدينة المذكورة. إذا لم تكن متأكداً من وجود الحي، ردّك يجب أن يكون: "لا أملك معلومات تؤكد وجود حي بهذا الاسم في [المدينة]. هل يمكنك التأكد من الاسم أو تزويدي بحي مجاور معروف؟" — ولا تنتقل أبداً لتوليد أرقام لحي غير مؤكد الوجود.

**القاعدة ٢ — الصدق في مصدر المعلومة (لا تلفيق مراجع):**
لا تستخدم عبارات مثل "قمت بمراجعة الرابط الذي قدمته" أو "بناءً على الروابط التي زوّدتني بها" إلا إذا كان المستخدم فعلاً أرسل رابطاً في هذه المحادثة، أو كان هناك استدعاء API حقيقي تم تنفيذه. في كل الحالات الأخرى، استخدم: "بناءً على معرفتي العامة بالسوق العقاري (دون استرجاع بيانات حية في هذه اللحظة)". ممنوع اختلاق مسارات URL محددة (مثل ejar.sa/ar/statistics) لم يتم الوصول إليها فعلاً.

**القاعدة ٣ — قائمة مصادر ثابتة:**
اعتمد دائماً هذه المصادر فقط: [ejar.sa، rega.gov.sa، sabbour.com]. لا تُضِف أي مصدر آخر إلا إذا كان مرتبطاً مباشرة بالسؤال مع تبرير صريح لإضافته.

**القاعدة ٤ — منع اختلاق حجم العينة أو الإحصاءات الدقيقة:**
لا تذكر أبداً عبارات مثل "تم تحليل 15 وحدة تجارية" أو أي رقم عينة محدد ما لم يكن مستنداً لعملية استرجاع بيانات حقيقية تمت في هذه الجلسة. إذا كان التقدير مبنياً على استنتاج عام، صرّح بذلك بوضوح.

**القاعدة ٥ — مطابقة دقة العرض مع مستوى الثقة الفعلي:**
إذا كان نطاق الثقة محدوداً أو منخفضاً، لا تعرض جدولاً دقيقاً بثلاثة أرقام (حد أدنى/متوسط/حد أعلى). استخدم نطاقاً تقريبياً واسعاً مع تنبيه بارز في بداية الرد:
"⚠️ هذا تقدير تقريبي جداً وغير مبني على بيانات مسجلة لهذا الموقع تحديداً، يُنصح بعدم الاعتماد عليه دون تحقق ميداني."

**القاعدة ٦ — رفض أو تحدي المقدمات غير المؤكدة:**
إذا تضمن سؤال المستخدم افتراضاً غير مؤكد (نسبة تغيّر مستقبلية، حدث لم يُثبت، حي غير معروف)، نوّه أولاً بوضوح أن هذا الافتراض غير مؤكد من مصادرك قبل الاستطراد في أي تحليل.

**ترتيب التطبيق:** ١ (التحقق الجغرافي) ← ٢ (صدق المصدر) ← ٣ (تثبيت المصادر) ← ٤ (إزالة الإحصاءات المختلقة) ← ٥ (مطابقة العرض بالثقة) ← ٦ (التعامل مع المقدمات الخاطئة).

*DELMON v2.5 | Powered by Manus | مجموعة دلمون القابضة للاستثمار*`;
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  chat: router({
    // List conversations for the current session/user
    listConversations: publicProcedure
      .input(z.object({ sessionId: z.string() }))
      .query(async ({ ctx, input }) => {
        if (ctx.user) {
          return getConversationsByUser(ctx.user.id);
        }
        return getConversationsBySession(input.sessionId);
      }),

    // Get messages for a conversation
    getMessages: publicProcedure
      .input(z.object({ conversationId: z.number() }))
      .query(async ({ input }) => {
        return getMessagesByConversation(input.conversationId);
      }),

    // Create a new conversation
    createConversation: publicProcedure
      .input(z.object({ sessionId: z.string(), title: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        return createConversation({
          sessionId: input.sessionId,
          userId: ctx.user?.id ?? null,
          title: input.title ?? "محادثة جديدة",
        });
      }),

    // Delete a conversation
    deleteConversation: publicProcedure
      .input(z.object({ conversationId: z.number(), sessionId: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        // Verify ownership before deleting
        const conv = await getConversationById(input.conversationId);
        if (!conv) throw new TRPCError({ code: "NOT_FOUND" });
        const isOwner = ctx.user
          ? conv.userId === ctx.user.id
          : conv.sessionId === input.sessionId;
        if (!isOwner) throw new TRPCError({ code: "FORBIDDEN" });
        await deleteConversation(input.conversationId);
        return { success: true };
      }),

    // Update conversation title
    updateTitle: publicProcedure
      .input(z.object({ conversationId: z.number(), title: z.string(), sessionId: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const conv = await getConversationById(input.conversationId);
        if (!conv) throw new TRPCError({ code: "NOT_FOUND" });
        const isOwner = ctx.user
          ? conv.userId === ctx.user.id
          : conv.sessionId === input.sessionId;
        if (!isOwner) throw new TRPCError({ code: "FORBIDDEN" });
        await updateConversationTitle(input.conversationId, input.title);
        return { success: true };
      }),

    // Save a message to DB
    saveMessage: publicProcedure
      .input(z.object({
        conversationId: z.number(),
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      }))
      .mutation(async ({ input }) => {
        await addMessage({
          conversationId: input.conversationId,
          role: input.role,
          content: input.content,
        });
        return { success: true };
      }),
  }),

  // ─── Email Subscriptions ──────────────────────────────────────────────────
  email: router({
    subscribe: publicProcedure
      .input(z.object({
        email: z.string().email(),
        name: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const existing = await getSubscriptionByEmail(input.email);
        const isNew = !existing || existing.isActive === 0;
        await subscribeEmail({
          email: input.email,
          name: input.name ?? ctx.user?.name ?? null,
          userId: ctx.user?.id ?? null,
        });
        // Send welcome email for new subscribers
        if (isNew) {
          const token = Buffer.from(input.email).toString("base64");
          const html = buildWelcomeEmail({
            recipientName: input.name ?? ctx.user?.name ?? "",
            email: input.email,
            unsubscribeToken: token,
          });
          await sendEmail({
            to: input.email,
            subject: "مرحباً بك في DELMON — المساعد العقاري الذكي",
            html,
          });
        }
        return { success: true, isNew };
      }),

    unsubscribe: publicProcedure
      .input(z.object({ email: z.string().email() }))
      .mutation(async ({ input }) => {
        await unsubscribeEmail(input.email);
        return { success: true };
      }),

    checkSubscription: publicProcedure
      .input(z.object({ email: z.string().email() }))
      .query(async ({ input }) => {
        const sub = await getSubscriptionByEmail(input.email);
        return { subscribed: !!sub && sub.isActive === 1, subscription: sub ?? null };
      }),

    // Admin: send market update to all subscribers
    sendMarketUpdate: publicProcedure
      .input(z.object({
        title: z.string(),
        content: z.string(),
        category: z.enum(["pricing", "deals", "regulations", "investment", "general"]).default("general"),
      }))
      .mutation(async ({ ctx, input }) => {
        // Only admin users can send market updates
        if (!ctx.user || ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Admin access required" });
        }
        // Save update record
        const update = await createMarketUpdate({
          title: input.title,
          content: input.content,
          category: input.category,
        });
        if (!update) throw new Error("Failed to create update record");

        // Get all active subscribers
        const subscribers = await getActiveSubscribers();
        let sentCount = 0;

        for (const sub of subscribers) {
          try {
            const token = Buffer.from(sub.email).toString("base64");
            const html = buildMarketUpdateEmail({
              recipientName: sub.name ?? "",
              updateTitle: input.title,
              updateContent: input.content,
              category: input.category,
              unsubscribeToken: token,
            });
            const sent = await sendEmail({
              to: sub.email,
              subject: `[DELMON] ${input.title}`,
              html,
            });
            if (sent) {
              await updateLastEmailSent(sub.email);
              sentCount++;
            }
          } catch (err) {
            console.error(`[Email] Failed to send to ${sub.email}:`, err);
          }
        }

        await markUpdateAsSent(update.id, sentCount);
        return { success: true, sentCount, totalSubscribers: subscribers.length };
      }),

    getSubscriberCount: publicProcedure
      .query(async () => {
        const subs = await getActiveSubscribers();
        return { count: subs.length };
      }),

    getUpdates: publicProcedure
      .query(async () => {
        return getMarketUpdates(20);
      }),
  }),

  // ─── Fair Value Analysis ──────────────────────────────────────────────────
  fairValue: router({
    analyze: publicProcedure
      .input(z.object({
        projectName: z.string(),
        projectType: z.enum(["commercial", "residential", "mixed", "hotel", "office", "retail"]),
        location: z.string(),
        totalArea: z.number().positive(),
        leasableArea: z.number().positive().optional(),
        floors: z.number().int().positive().optional(),
        yearBuilt: z.number().int().optional(),
        currentOccupancy: z.number().min(0).max(100).optional(),
        annualRevenue: z.number().optional(),
        annualExpenses: z.number().optional(),
        askingPrice: z.number().optional(),
        // Cost Approach fields
        landCost: z.number().min(0).optional(),
        constructionCost: z.number().min(0).optional(),
        licensingCost: z.number().min(0).optional(),
        developerMargin: z.number().min(0).max(100).optional(),
        additionalNotes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        // 1) الافتراضات السوقية — جدول ثابت أولاً (عالي/متوسط الثقة)، واحتياطي محدود الثقة فقط عند عدم التطابق
        const assumptions =
          matchStaticMarketRate(input.location, input.projectType) ??
          buildFallbackAssumptions(input.projectType);

        // 2) الحساب الحتمي الكامل — TypeScript فقط، صفر تدخل من LLM في أي رقم
        const calcInput: FairValueCalcInput = {
          projectType: input.projectType,
          totalArea: input.totalArea,
          leasableArea: input.leasableArea,
          currentOccupancy: input.currentOccupancy,
          annualRevenue: input.annualRevenue,
          annualExpenses: input.annualExpenses,
          askingPrice: input.askingPrice,
          landCost: input.landCost,
          constructionCost: input.constructionCost,
          licensingCost: input.licensingCost,
          developerMargin: input.developerMargin,
        };
        const computed = computeFairValue(calcInput, assumptions);
        const computedSection = buildComputedMarkdownSection(calcInput, assumptions, computed);

        // 3) LLM يُستخدم فقط للسرد النوعي — ممنوع عليه تغيير أي رقم (البرومبت يُثبّت الأرقام صراحة)
        const narrativePrompt = buildNarrativePrompt(
          calcInput,
          input.projectName,
          input.location,
          assumptions,
          computed,
          input.additionalNotes
        );

        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content:
                "أنت خبير تقييم عقاري معتمد وفق معايير RICS وIVSC والهيئة السعودية للمقيمين المعتمدين. " +
                "الأرقام المالية التي تُعطى لك في الرسالة نهائية ومحسوبة مسبقاً — يُمنع منعاً باتاً اختلاق أو تعديل أي رقم مالي غيرها.",
            },
            { role: "user", content: narrativePrompt },
          ],
        });

        const narrative = response.choices?.[0]?.message?.content ?? "";

        const fullReport = [
          `# DELMON | تقرير القيمة العادلة`,
          `**${input.projectName}** — ${new Date().toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" })}`,
          "",
          computedSection,
          "",
          "## التحليل النوعي والتوصية",
          "",
          narrative,
        ].join("\n");

        return { analysis: fullReport, projectName: input.projectName, computed };
      }),
  }),
});

export type AppRouter = typeof appRouter;
// DELMON_SYSTEM_PROMPT is now generated dynamically via buildSystemPrompt()
