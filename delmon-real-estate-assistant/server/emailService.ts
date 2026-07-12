/**
 * Email Service — DELMON Real Estate Assistant
 * Uses Resend API to send market update notifications to subscribers
 */

interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

interface ResendResponse {
  id?: string;
  error?: { message: string; name: string };
}

export async function sendEmail(options: SendEmailOptions): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.EMAIL_FROM || "DELMON <noreply@delmoninvest.com>";

  if (!apiKey) {
    console.warn("[EmailService] RESEND_API_KEY not set — skipping email send");
    return false;
  }

  try {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: Array.isArray(options.to) ? options.to : [options.to],
        subject: options.subject,
        html: options.html,
        text: options.text,
      }),
    });

    const data = (await resp.json()) as ResendResponse;

    if (!resp.ok) {
      console.error("[EmailService] Failed to send email:", data.error);
      return false;
    }

    console.log("[EmailService] Email sent successfully:", data.id);
    return true;
  } catch (err) {
    console.error("[EmailService] Error sending email:", err);
    return false;
  }
}

/** Get the app base URL — falls back to the known production domain */
function getAppUrl(): string {
  return process.env.APP_URL || "https://delmonrea-nvvbuana.manus.space";
}

/** Build HTML email template for market updates */
export function buildMarketUpdateEmail(params: {
  recipientName: string;
  updateTitle: string;
  updateContent: string;
  category: string;
  unsubscribeToken: string;
}): string {
  const categoryLabels: Record<string, string> = {
    pricing: "📊 تسعير السوق",
    deals: "🏢 الصفقات العقارية",
    regulations: "📋 الإجراءات النظامية",
    investment: "💰 التحليل الاستثماري",
    general: "📰 أخبار عامة",
  };

  const categoryLabel = categoryLabels[params.category] || "📰 تحديث عقاري";
  const date = new Date().toLocaleDateString("ar-SA", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${params.updateTitle}</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background: #f8f7f2; margin: 0; padding: 0; direction: rtl; }
    .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #1e2210 0%, #2d3415 100%); padding: 32px 24px; text-align: center; }
    .header-logo { width: 60px; height: 60px; background: #7a8a2e; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 900; color: white; margin-bottom: 12px; }
    .header h1 { color: white; margin: 0; font-size: 22px; font-weight: 800; }
    .header p { color: #a0b040; margin: 4px 0 0; font-size: 13px; }
    .badge { display: inline-block; background: rgba(122,138,46,0.2); color: #a0b040; border: 1px solid rgba(122,138,46,0.4); padding: 4px 12px; border-radius: 20px; font-size: 12px; margin-top: 12px; }
    .body { padding: 32px 24px; }
    .greeting { font-size: 16px; color: #1e2210; margin-bottom: 8px; }
    .update-title { font-size: 20px; font-weight: 800; color: #1e2210; margin: 16px 0 12px; border-right: 4px solid #7a8a2e; padding-right: 12px; }
    .update-content { font-size: 14px; color: #3d4a1a; line-height: 1.8; background: #f8f7f2; border-radius: 8px; padding: 20px; }
    .date-row { font-size: 12px; color: #6b7560; margin-top: 16px; }
    .cta { text-align: center; margin: 28px 0; }
    .cta a { background: #7a8a2e; color: white; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-size: 14px; font-weight: 700; }
    .footer { background: #f0f2e4; padding: 20px 24px; text-align: center; border-top: 1px solid #d4d9b8; }
    .footer p { color: #6b7560; font-size: 11px; margin: 4px 0; }
    .footer a { color: #7a8a2e; text-decoration: none; }
    .divider { height: 1px; background: #d4d9b8; margin: 20px 0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="header-logo">د</div>
      <h1>DELMON</h1>
      <p>المساعد العقاري الذكي — مجموعة دلمون القابضة للاستثمار</p>
      <div class="badge">${categoryLabel}</div>
    </div>
    <div class="body">
      <p class="greeting">السلام عليكم ورحمة الله، ${params.recipientName || "عزيزي المشترك"}</p>
      <p style="color:#6b7560; font-size:13px;">لديك تحديث جديد من المساعد العقاري الذكي DELMON:</p>
      <div class="divider"></div>
      <div class="update-title">${params.updateTitle}</div>
      <div class="update-content">${params.updateContent.replace(/\n/g, "<br>")}</div>
      <p class="date-row">📅 تاريخ التحديث: ${date}</p>
      <div class="cta">
        <a href="${getAppUrl()}">فتح المساعد العقاري DELMON</a>
      </div>
    </div>
    <div class="footer">
      <p>مجموعة دلمون القابضة للاستثمار — جازان · خميس مشيط · أبها · الرياض</p>
      <p>تلقيت هذا البريد لأنك مشترك في تحديثات DELMON العقارية.</p>
      <p><a href="${getAppUrl()}/unsubscribe?token=${params.unsubscribeToken}">إلغاء الاشتراك</a></p>
    </div>
  </div>
</body>
</html>`;
}

/** Send welcome email to new subscriber */
export function buildWelcomeEmail(params: { recipientName: string; email: string; unsubscribeToken: string }): string {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>مرحباً بك في DELMON</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background: #f8f7f2; margin: 0; padding: 0; direction: rtl; }
    .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #1e2210 0%, #2d3415 100%); padding: 40px 24px; text-align: center; }
    .logo { width: 80px; height: 80px; background: #7a8a2e; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 36px; font-weight: 900; color: white; margin-bottom: 16px; }
    .header h1 { color: white; margin: 0; font-size: 28px; font-weight: 900; letter-spacing: 2px; }
    .header p { color: #a0b040; margin: 8px 0 0; font-size: 14px; }
    .body { padding: 36px 24px; }
    .welcome-box { background: linear-gradient(135deg, #f0f2e4, #e8eccc); border-radius: 12px; padding: 24px; margin-bottom: 24px; border-right: 4px solid #7a8a2e; }
    .welcome-box h2 { color: #1e2210; margin: 0 0 8px; font-size: 18px; }
    .welcome-box p { color: #3d4a1a; font-size: 14px; line-height: 1.7; margin: 0; }
    .features { margin: 24px 0; }
    .feature { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 16px; }
    .feature-icon { font-size: 24px; flex-shrink: 0; }
    .feature-text h3 { color: #1e2210; margin: 0 0 4px; font-size: 14px; font-weight: 700; }
    .feature-text p { color: #6b7560; margin: 0; font-size: 13px; }
    .cta { text-align: center; margin: 32px 0; }
    .cta a { background: #7a8a2e; color: white; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-size: 15px; font-weight: 700; }
    .footer { background: #f0f2e4; padding: 20px 24px; text-align: center; border-top: 1px solid #d4d9b8; }
    .footer p { color: #6b7560; font-size: 11px; margin: 4px 0; }
    .footer a { color: #7a8a2e; text-decoration: none; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">د</div>
      <h1>DELMON</h1>
      <p>المساعد العقاري الذكي</p>
    </div>
    <div class="body">
      <div class="welcome-box">
        <h2>🎉 مرحباً بك، ${params.recipientName || "عزيزي المشترك"}!</h2>
        <p>تم تسجيل بريدك الإلكتروني <strong>${params.email}</strong> بنجاح في قائمة تحديثات DELMON العقارية. ستصلك الآن أحدث التحليلات والتقارير السوقية مباشرةً إلى بريدك.</p>
      </div>
      <div class="features">
        <div class="feature">
          <div class="feature-icon">📊</div>
          <div class="feature-text">
            <h3>تسعير السوق</h3>
            <p>متوسطات الأسعار بمنهجية أدنى / وسط مرجّح / أعلى</p>
          </div>
        </div>
        <div class="feature">
          <div class="feature-icon">🏢</div>
          <div class="feature-text">
            <h3>متابعة الصفقات</h3>
            <p>آخر الصفقات المسجّلة في السوق التجاري والسكني</p>
          </div>
        </div>
        <div class="feature">
          <div class="feature-icon">💰</div>
          <div class="feature-text">
            <h3>التحليل الاستثماري</h3>
            <p>Cap Rate، IRR، NPV، وتحليل القيمة العادلة للمشاريع</p>
          </div>
        </div>
        <div class="feature">
          <div class="feature-icon">📋</div>
          <div class="feature-text">
            <h3>الإجراءات النظامية</h3>
            <p>تحديثات أنظمة هيئة العقار وZATCA ومنصة إيجار</p>
          </div>
        </div>
      </div>
      <div class="cta">
        <a href="${getAppUrl()}">ابدأ الاستخدام الآن</a>
      </div>
    </div>
    <div class="footer">
      <p>مجموعة دلمون القابضة للاستثمار — جازان · خميس مشيط · أبها · الرياض</p>
      <p><a href="${getAppUrl()}/unsubscribe?token=${params.unsubscribeToken}">إلغاء الاشتراك</a></p>
    </div>
  </div>
</body>
</html>`;
}
