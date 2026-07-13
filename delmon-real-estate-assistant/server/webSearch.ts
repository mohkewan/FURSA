/**
 * خدمة البحث الذكي على الإنترنت
 * تستخدم Brave Search API للبحث في المصادر العقارية السعودية المفتوحة
 *
 * إصلاح جوهري (راجع commit سابق لـ fairValue): تمت إزالة buildFallbackResults()
 * التي كانت تُرجع روابط ومصادر "مُلفّقة" (ejar.sa/ar/statistics إلخ) عند فشل
 * البحث الفعلي — وكانت تُحقن في سياق المحادثة وكأنها نتائج بحث حقيقية، بما
 * يناقض مباشرة "القاعدة ٢" في buildSystemPrompt() (ممنوع اختلاق مصادر لم يُرجع
 * إليها فعلاً). الآن: فشل البحث = نتائج فارغة صريحة + إشعار صريح لـ LLM بذلك.
 */

interface SearchResult {
  title: string;
  url: string;
  description: string;
  source: string;
}

interface WebSearchResponse {
  results: SearchResult[];
  query: string;
  timestamp: string;
  /** true إذا حاولنا البحث فعلياً ولم نجد نتائج (يختلف عن عدم المحاولة أصلاً) */
  attemptedButEmpty: boolean;
}

/**
 * بناء استعلام بحث ذكي متخصص في العقارات السعودية — يعطي الأولوية للمصادر الرسمية
 */
export function buildRealEstateQuery(userMessage: string): string {
  const currentYear = new Date().getFullYear();

  const isPricingQuery = /سعر|أسعار|إيجار|متوسط|قيمة|تكلفة|عائد|نسبة|إشغال/i.test(userMessage);
  const isDealsQuery = /صفقة|مبيعات|سوق|اتجاه|تقرير|إحصاء|مؤشر/i.test(userMessage);
  const isRegulationQuery = /نظام|قانون|لائحة|قرار|وزارة|هيئة|تعديل|ضريبة|رسوم/i.test(userMessage);

  if (isPricingQuery) {
    return `${userMessage} متوسط أسعار ${currentYear} site:ejar.sa OR site:rega.gov.sa OR site:data.gov.sa OR site:sabbour.com`;
  }
  if (isDealsQuery) {
    return `${userMessage} صفقات مسجّلة ${currentYear} site:rega.gov.sa OR site:data.gov.sa OR site:argaam.com OR site:aleqt.com`;
  }
  if (isRegulationQuery) {
    return `${userMessage} السعودية ${currentYear} site:rega.gov.sa OR site:momah.gov.sa OR site:zatca.gov.sa OR site:housing.gov.sa`;
  }
  return `${userMessage} السوق العقاري السعودي ${currentYear}`;
}

/**
 * البحث باستخدام Brave Search API — المصدر الأساسي إن توفر مفتاح API
 */
export async function searchWeb(query: string, maxResults: number = 5): Promise<WebSearchResponse> {
  const apiKey = process.env.BRAVE_SEARCH_API_KEY;

  if (!apiKey) {
    console.warn("[WebSearch] BRAVE_SEARCH_API_KEY غير مُعرّف — سيُستخدم DuckDuckGo كبديل أضعف موثوقية");
    return searchDuckDuckGo(query, maxResults);
  }

  try {
    const url = new URL("https://api.search.brave.com/res/v1/web/search");
    url.searchParams.set("q", query);
    url.searchParams.set("count", maxResults.toString());
    url.searchParams.set("search_lang", "ar");
    url.searchParams.set("country", "SA");
    url.searchParams.set("text_decorations", "false");

    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip",
        "X-Subscription-Token": apiKey,
      },
    });

    if (!response.ok) {
      throw new Error(`Brave Search API error: ${response.status}`);
    }

    const data = await response.json();
    const webResults = data.web?.results || [];

    const results: SearchResult[] = webResults.slice(0, maxResults).map((r: any) => ({
      title: r.title || "",
      url: r.url || "",
      description: r.description || r.extra_snippets?.[0] || "",
      source: extractDomain(r.url || ""),
    }));

    return {
      results,
      query,
      timestamp: new Date().toISOString(),
      attemptedButEmpty: results.length === 0,
    };
  } catch (error) {
    console.error("[WebSearch] Brave Search failed, falling back to DuckDuckGo:", error);
    return searchDuckDuckGo(query, maxResults);
  }
}

/**
 * البحث عبر DuckDuckGo كبديل مجاني (بدون API key) — ضعيف مع الاستعلامات العربية،
 * يُستخدم فقط كملاذ ثانٍ. عند عدم وجود نتائج: نُرجع نتائج فارغة صراحة (لا تلفيق).
 */
async function searchDuckDuckGo(query: string, maxResults: number = 5): Promise<WebSearchResponse> {
  try {
    const url = new URL("https://api.duckduckgo.com/");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("no_html", "1");
    url.searchParams.set("skip_disambig", "1");
    url.searchParams.set("kl", "ar-sa");

    const response = await fetch(url.toString(), {
      headers: { "User-Agent": "DELMON-RealEstate-Assistant/1.0" },
    });

    if (!response.ok) {
      throw new Error(`DuckDuckGo API error: ${response.status}`);
    }

    const data = await response.json();
    const results: SearchResult[] = [];

    if (data.AbstractText && data.AbstractURL) {
      results.push({
        title: data.Heading || query,
        url: data.AbstractURL,
        description: data.AbstractText,
        source: extractDomain(data.AbstractURL),
      });
    }

    if (data.RelatedTopics) {
      for (const topic of data.RelatedTopics.slice(0, maxResults - 1)) {
        if (topic.FirstURL && topic.Text) {
          results.push({
            title: topic.Text.substring(0, 80),
            url: topic.FirstURL,
            description: topic.Text,
            source: extractDomain(topic.FirstURL),
          });
        }
      }
    }

    return {
      results: results.slice(0, maxResults),
      query,
      timestamp: new Date().toISOString(),
      attemptedButEmpty: results.length === 0,
    };
  } catch (error) {
    console.error("[WebSearch] DuckDuckGo failed:", error);
    // فشل تام — نتائج فارغة صراحة، بلا أي رابط مُلفّق
    return { results: [], query, timestamp: new Date().toISOString(), attemptedButEmpty: true };
  }
}

/** استخراج اسم النطاق من URL */
function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return url;
  }
}

/** تنسيق نتائج البحث الفعلية لإدراجها في سياق المحادثة — لا يُستدعى إلا عند وجود نتائج حقيقية */
export function formatSearchResultsForContext(searchResponse: WebSearchResponse): string {
  if (!searchResponse.results.length) return "";

  const lines = [
    `\n\n---\n**[بيانات مستحدثة من الإنترنت — ${new Date().toLocaleDateString("ar-SA")}]**\n`,
    `استعلام البحث: "${searchResponse.query}"\n`,
  ];

  searchResponse.results.forEach((r, i) => {
    lines.push(`**${i + 1}. ${r.title}** (${r.source})`);
    if (r.description) {
      lines.push(`   ${r.description.substring(0, 200)}${r.description.length > 200 ? "..." : ""}`);
    }
    lines.push(`   🔗 ${r.url}\n`);
  });

  lines.push("---\n");
  return lines.join("\n");
}

/**
 * إشعار صريح لـ LLM عند فشل البحث الحي تماماً — بديل buildFallbackResults() المحذوفة.
 * لا روابط، لا مصادر، فقط تعليمات واضحة تُفعّل "القاعدة ٢" في system prompt.
 */
export function buildNoLiveResultsNotice(query: string): string {
  return `\n\n---\n**[تنبيه نظام]** لم يتم العثور على نتائج بحث حية لاستعلام "${query}" في هذه اللحظة (لا يوجد BRAVE_SEARCH_API_KEY مُعرّف أو فشل كل مصادر البحث المتاحة). ` +
    `أجب بناءً على معرفتك العامة بالسوق العقاري فقط، وصرّح صراحةً بذلك للمستخدم — لا تدّعِ استرجاع بيانات حية أو ذكر مصادر لم يتم الوصول إليها فعلياً في هذه المحادثة.\n---\n`;
}

/** تحديد ما إذا كان السؤال يحتاج بحثاً على الإنترنت */
export function needsWebSearch(message: string): boolean {
  const searchTriggers = [
    /سعر|أسعار|إيجار|متوسط|قيمة|تكلفة|عائد|نسبة|إشغال/i,
    /صفقة|مبيعات|سوق|اتجاه|تقرير|إحصاء|أخبار|تحديث|جديد/i,
    /حي|منطقة|مدينة|مشروع|مجمع|برج|مول/i,
    /نظام|قانون|لائحة|قرار|وزارة|هيئة|تعديل/i,
    /استثمار|عائد|ربح|خسارة|جدوى|تقييم|تحليل/i,
  ];

  return searchTriggers.some((pattern) => pattern.test(message));
}
