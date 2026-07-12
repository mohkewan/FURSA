import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  conversations, emailSubscriptions, InsertConversation, InsertEmailSubscription,
  InsertMarketUpdate, InsertMessage, InsertUser, marketUpdates, messages, users
} from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) { console.warn("[Database] Cannot upsert user: database not available"); return; }
  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];
    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
    if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
    else if (user.openId === ENV.ownerOpenId) { values.role = 'admin'; updateSet.role = 'admin'; }
    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
    await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) { console.warn("[Database] Cannot get user: database not available"); return undefined; }
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// ─── Conversations ───────────────────────────────────────────────────────────

export async function createConversation(data: InsertConversation) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(conversations).values(data);
  const insertId = (result as any)[0]?.insertId ?? 0;
  const rows = await db.select().from(conversations).where(eq(conversations.id, insertId)).limit(1);
  return rows[0];
}

export async function getConversationsBySession(sessionId: string) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(conversations)
    .where(eq(conversations.sessionId, sessionId))
    .orderBy(desc(conversations.updatedAt));
}

export async function getConversationsByUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(conversations)
    .where(eq(conversations.userId, userId))
    .orderBy(desc(conversations.updatedAt));
}

export async function getConversationById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(conversations).where(eq(conversations.id, id)).limit(1);
  return rows[0];
}

export async function updateConversationTitle(id: number, title: string) {
  const db = await getDb();
  if (!db) return;
  await db.update(conversations).set({ title }).where(eq(conversations.id, id));
}

export async function deleteConversation(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(messages).where(eq(messages.conversationId, id));
  await db.delete(conversations).where(eq(conversations.id, id));
}

// ─── Messages ────────────────────────────────────────────────────────────────

export async function addMessage(data: InsertMessage) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(messages).values(data);
}

export async function getMessagesByConversation(conversationId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(messages.createdAt);
}

// ─── Email Subscriptions ─────────────────────────────────────────────────────

export async function subscribeEmail(data: InsertEmailSubscription) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(emailSubscriptions)
    .values({ ...data, isActive: 1 })
    .onDuplicateKeyUpdate({ set: { isActive: 1, unsubscribedAt: null, name: data.name ?? null } });
  const rows = await db.select().from(emailSubscriptions)
    .where(eq(emailSubscriptions.email, data.email)).limit(1);
  return rows[0];
}

export async function unsubscribeEmail(email: string) {
  const db = await getDb();
  if (!db) return;
  await db.update(emailSubscriptions)
    .set({ isActive: 0, unsubscribedAt: new Date() })
    .where(eq(emailSubscriptions.email, email));
}

export async function getActiveSubscribers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(emailSubscriptions)
    .where(eq(emailSubscriptions.isActive, 1))
    .orderBy(emailSubscriptions.subscribedAt);
}

export async function getSubscriptionByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(emailSubscriptions)
    .where(eq(emailSubscriptions.email, email)).limit(1);
  return rows[0];
}

export async function updateLastEmailSent(email: string) {
  const db = await getDb();
  if (!db) return;
  await db.update(emailSubscriptions)
    .set({ lastEmailSentAt: new Date() })
    .where(eq(emailSubscriptions.email, email));
}

// ─── Market Updates ──────────────────────────────────────────────────────────

export async function createMarketUpdate(data: InsertMarketUpdate) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(marketUpdates).values(data);
  const insertId = (result as any)[0]?.insertId ?? 0;
  const rows = await db.select().from(marketUpdates).where(eq(marketUpdates.id, insertId)).limit(1);
  return rows[0];
}

export async function getMarketUpdates(limit = 20) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(marketUpdates)
    .orderBy(desc(marketUpdates.createdAt))
    .limit(limit);
}

export async function markUpdateAsSent(id: number, sentCount: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(marketUpdates)
    .set({ sentAt: new Date(), sentCount })
    .where(eq(marketUpdates.id, id));
}
