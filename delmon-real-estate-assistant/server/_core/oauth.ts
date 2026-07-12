import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import type { Express, Request, Response } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";
import { sendEmail, buildWelcomeEmail } from "../emailService";

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

export function registerOAuthRoutes(app: Express) {
  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");

    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }

    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);

      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }

      await db.upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: new Date(),
      });

      // Auto-subscribe user email to market updates if available and not already subscribed
      if (userInfo.email) {
        try {
          const existing = await db.getSubscriptionByEmail(userInfo.email);
          if (!existing) {
            await db.subscribeEmail({ email: userInfo.email, name: userInfo.name || undefined });
            const token = Buffer.from(userInfo.email).toString("base64");
            const emailHtml = buildWelcomeEmail({ recipientName: userInfo.name || "مستخدم", email: userInfo.email!, unsubscribeToken: token });
            await sendEmail({
              to: userInfo.email,
              subject: "🏠 مرحباً بك في DELMON — المساعد العقاري الذكي",
              html: emailHtml,
            });
          }
        } catch (e) {
          console.warn("[OAuth] Auto-subscribe email failed:", e);
        }
      }

      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS,
      });

      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });

      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}
