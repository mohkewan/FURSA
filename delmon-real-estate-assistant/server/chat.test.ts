import { describe, expect, it, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// Mock database helpers
vi.mock("./db", () => ({
  createConversation: vi.fn(async (data) => ({
    id: 1,
    sessionId: data.sessionId,
    userId: data.userId ?? null,
    title: data.title ?? "محادثة جديدة",
    createdAt: new Date(),
    updatedAt: new Date(),
  })),
  getConversationsBySession: vi.fn(async () => [
    {
      id: 1,
      sessionId: "test-session",
      userId: null,
      title: "محادثة اختبار",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]),
  getConversationsByUser: vi.fn(async () => []),
  getConversationById: vi.fn(async (id) =>
    id === 1
      ? { id: 1, sessionId: "test-session", userId: null, title: "محادثة جديدة", createdAt: new Date(), updatedAt: new Date() }
      : undefined
  ),
  deleteConversation: vi.fn(async () => undefined),
  addMessage: vi.fn(async () => undefined),
  getMessagesByConversation: vi.fn(async () => [
    { id: 1, conversationId: 1, role: "user", content: "مرحباً", createdAt: new Date() },
    { id: 2, conversationId: 1, role: "assistant", content: "أهلاً وسهلاً", createdAt: new Date() },
  ]),
  updateConversationTitle: vi.fn(async () => undefined),
  upsertUser: vi.fn(async () => undefined),
  getUserByOpenId: vi.fn(async () => undefined),
}));

function createPublicCtx(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

function createAuthCtx(): TrpcContext {
  return {
    user: {
      id: 42,
      openId: "test-user-42",
      name: "محمد كمال",
      email: "test@delmon.com",
      loginMethod: "manus",
      role: "admin",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

describe("chat.createConversation", () => {
  it("creates a conversation for anonymous session", async () => {
    const caller = appRouter.createCaller(createPublicCtx());
    const result = await caller.chat.createConversation({ sessionId: "test-session-123" });
    expect(result).toBeDefined();
    expect(result?.id).toBe(1);
    expect(result?.title).toBe("محادثة جديدة");
  });

  it("creates a conversation with custom title", async () => {
    const caller = appRouter.createCaller(createPublicCtx());
    const result = await caller.chat.createConversation({
      sessionId: "test-session-123",
      title: "استفسار عن سعر المتر في الرياض",
    });
    expect(result?.title).toBe("استفسار عن سعر المتر في الرياض");
  });
});

describe("chat.listConversations", () => {
  it("returns conversations for anonymous session", async () => {
    const caller = appRouter.createCaller(createPublicCtx());
    const result = await caller.chat.listConversations({ sessionId: "test-session" });
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it("returns conversations for authenticated user", async () => {
    const caller = appRouter.createCaller(createAuthCtx());
    const result = await caller.chat.listConversations({ sessionId: "test-session" });
    expect(Array.isArray(result)).toBe(true);
  });
});

describe("chat.getMessages", () => {
  it("returns messages for a conversation", async () => {
    const caller = appRouter.createCaller(createPublicCtx());
    const result = await caller.chat.getMessages({ conversationId: 1 });
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(2);
    expect(result[0]?.role).toBe("user");
    expect(result[1]?.role).toBe("assistant");
  });
});

describe("chat.saveMessage", () => {
  it("saves a user message", async () => {
    const caller = appRouter.createCaller(createPublicCtx());
    const result = await caller.chat.saveMessage({
      conversationId: 1,
      role: "user",
      content: "ما هو سعر المتر التجاري في جازان؟",
    });
    expect(result.success).toBe(true);
  });

  it("saves an assistant message", async () => {
    const caller = appRouter.createCaller(createPublicCtx());
    const result = await caller.chat.saveMessage({
      conversationId: 1,
      role: "assistant",
      content: "سعر المتر التجاري في جازان يتراوح بين 800 و 1200 ريال",
    });
    expect(result.success).toBe(true);
  });
});

describe("chat.deleteConversation", () => {
  it("deletes a conversation", async () => {
    const caller = appRouter.createCaller(createPublicCtx());
    const result = await caller.chat.deleteConversation({ conversationId: 1 });
    expect(result.success).toBe(true);
  });
});

describe("chat.updateTitle", () => {
  it("updates conversation title", async () => {
    const caller = appRouter.createCaller(createPublicCtx());
    const result = await caller.chat.updateTitle({
      conversationId: 1,
      title: "استفسار عن سعر الإيجار في أبها",
    });
    expect(result.success).toBe(true);
  });
});

describe("auth.logout", () => {
  it("clears session cookie and returns success", async () => {
    const ctx = createAuthCtx();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.logout();
    expect(result.success).toBe(true);
  });
});
