/**
 * خدمة البحث الذكي على الإنترنت
 * تستخدم Brave Search API للبحث في المصادر العقارية السعودية المفتوحة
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
}

// مصادر عقارية سعودية موثوقة يُعطى لها الأولوية
const TRUSTED_REAL_ESTATE_DOMAINS = [
  "ejar.sa",
  "rega.gov.sa",
  "moh.gov.sa",
  "housing.gov.sa",
  "zatca.gov.sa",
  "argaam.com",
  "aleqt.com",
  "alarabiya.net",
  "sabq.org",
  "okaz.com.sa",
  "alriyadh.com",
  "saudigazette.com.sa",
  "spa.gov.sa",
  "stats.gov.sa",
  "cma.org.sa",
  "realestate.com.sa",
  "bayut.sa",
  "aqar.fm",
];

/**
 * بناء استعلام بحث ذكي متخصص في العقارات السعودية — يعطي الأولوية للمصادر الرسمية
 */
export function buildRealEstateQuery(userMessage: string): string {
  const currentYear = new Date().getFullYear();

  // الكشف عن نوع السؤال
  const isPricingQuery = /سعر|أسعار|إيجار|متوسط|قيمة|تكلفة|عائد|نسبة|إشغال/i.test(userMessage);
  const isDealsQuery = /صفقة|مبيعات|سوق|اتجاه|تقرير|إحصاء|مؤشر/i.test(userMessage);
  const isRegulationQuery = /نظام|قانون|لائحة|قرار|وزارة|هيئة|تعديل|ضريبة|رسوم/i.test(userMessage);

  if (isPricingQuery) {
    // للتسعير: البحث في إيجار وهيئة العقار أولاً
    return `${userMessage} متوسط أسعار ${currentYear} site:ejar.sa OR site:rega.gov.sa OR site:data.gov.sa OR site:sabbour.com`;
  }

  if (isDealsQuery) {
    // للصفقات والإحصاءيات
    return `${userMessage} صفقات مسجّلة ${currentYear} site:rega.gov.sa OR site:data.gov.sa OR site:argaam.com OR site:aleqt.com`;
  }

  if (isRegulationQuery) {
    // للأنظمة والقوانين
    return `${userMessage} السعودية ${currentYear} site:rega.gov.sa OR site:momah.gov.sa OR site:zatca.gov.sa OR site:housing.gov.sa`;
  }

  // عام: سياق سعودي
  return `${userMessage} السوق العقاري السعودي ${currentYear}`;
}

/**
 * البحث باستخدام Brave Search API
 */
export async function searchWeb(
  query: string,
  maxResults: number = 5
): Promise<WebSearchResponse> {
  const apiKey = process.env.BRAVE_SEARCH_API_KEY;

  if (!apiKey) {
    // إذا لم يكن المفتاح متوفراً، نستخدم DuckDuckGo HTML scraping كبديل مجاني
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

    const results: SearchResult[] = webResults
      .slice(0, maxResults)
      .map((r: any) => ({
        title: r.title || "",
        url: r.url || "",
        description: r.description || r.extra_snippets?.[0] || "",
        source: extractDomain(r.url || ""),
      }));

    return {
      results,
      query,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error("[WebSearch] Brave Search failed, falling back to DuckDuckGo:", error);
    return searchDuckDuckGo(query, maxResults);
  }
}

/**
 * البحث عبر DuckDuckGo كبديل مجاني (بدون API key)
 */
async function searchDuckDuckGo(
  query: string,
  maxResults: number = 5
): Promise<WebSearchResponse> {
  try {
    // استخدام DuckDuckGo Instant Answer API
    const url = new URL("https://api.duckduckgo.com/");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("no_html", "1");
    url.searchParams.set("skip_disambig", "1");
    url.searchParams.set("kl", "ar-sa");

    const response = await fetch(url.toString(), {
      headers: {
        "User-Agent": "DELMON-RealEstate-Assistant/1.0",
      },
    });

    if (!response.ok) {
      throw new Error(`DuckDuckGo API error: ${response.status}`);
    }

    const data = await response.json();
    const results: SearchResult[] = [];

    // Abstract (النتيجة الرئيسية)
    if (data.AbstractText && data.AbstractURL) {
      results.push({
        title: data.Heading || query,
        url: data.AbstractURL,
        description: data.AbstractText,
        source: extractDomain(data.AbstractURL),
      });
    }

    // Related Topics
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

    // إذا لم نجد نتائج من DuckDuckGo، نُرجع نتائج عامة من المصادر الموثوقة
    if (results.length === 0) {
      return buildFallbackResults(query);
    }

    return {
      results: results.slice(0, maxResults),
      query,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error("[WebSearch] DuckDuckGo failed:", error);
    return buildFallbackResults(query);
  }
}

/**
 * نتائج احتياطية تشير لمصادر موثوقة
 */
function buildFallbackResults(query: string): WebSearchResponse {
  const currentYear = new Date().getFullYear();
  return {
    results: [
      {
        title: `بيانات السوق العقاري — منصة إيجار ${currentYear}`,
        url: "https://ejar.sa/ar/statistics",
        description: "إحصاءات وبيانات السوق العقاري السعودي من منصة إيجار الرسمية",
        source: "ejar.sa",
      },
      {
        title: `تقارير هيئة العقار السعودية ${currentYear}`,
        url: "https://rega.gov.sa/ar/reports",
        description: "التقارير الرسمية لهيئة العقار السعودية حول أسعار وحجم المعاملات",
        source: "rega.gov.sa",
      },
      {
        title: "مؤشرات السوق العقاري — أرقام",
        url: "https://argaam.com/ar/article/articledetail/sectorid/14",
        description: "تحليلات وبيانات السوق العقاري السعودي من منصة أرقام المالية",
        source: "argaam.com",
      },
    ],
    query,
    timestamp: new Date().toISOString(),
  };
}

/**
 * استخراج اسم النطاق من URL
 */
function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return url;
  }
}

/**
 * تنسيق نتائج البحث لإدراجها في سياق المحادثة
 */
export function formatSearchResultsForContext(
  searchResponse: WebSearchResponse
): string {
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
 * تحديد ما إذا كان السؤال يحتاج بحثاً على الإنترنت
 */
export function needsWebSearch(message: string): boolean {
  const searchTriggers = [
    // أسعار وبيانات سوق
    /سعر|أسعار|إيجار|متوسط|قيمة|تكلفة|عائد|نسبة|إشغال/i,
    // صفقات وأخبار
    /صفقة|مبيعات|سوق|اتجاه|تقرير|إحصاء|أخبار|تحديث|جديد/i,
    // مناطق ومشاريع
    /حي|منطقة|مدينة|مشروع|مجمع|برج|مول/i,
    // أنظمة وقوانين
    /نظام|قانون|لائحة|قرار|وزارة|هيئة|تعديل/i,
    // تحليل استثماري
    /استثمار|عائد|ربح|خسارة|جدوى|تقييم|تحليل/i,
  ];

  return searchTriggers.some((pattern) => pattern.test(message));
}
