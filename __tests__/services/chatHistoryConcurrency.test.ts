jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock("../../services/edgeFunctions", () => ({
  invokeEdgeFunction: jest.fn(),
}));

jest.mock("../../services/supabase", () => ({
  supabase: {
    storage: {
      from: jest.fn(() => ({
        upload: jest.fn(),
        createSignedUrl: jest.fn(),
      })),
    },
  },
}));

import { enqueueOps, flushOutbox, type HistoryDeps, type OutboxOp } from "../../services/chatHistory";

describe("chat history outbox concurrency", () => {
  it("flushes two accounts independently when both become active at once", async () => {
    const values = new Map<string, string>();
    const calls: string[] = [];
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const deps: HistoryDeps = {
      storage: {
        getItem: async (key) => values.get(key) ?? null,
        setItem: async (key, value) => { values.set(key, value); },
      },
      invoke: async (body) => {
        const conversationId = String(body.conversationId ?? "");
        calls.push(conversationId);
        if (conversationId === "conversation-a") await firstGate;
        return { data: { success: true }, error: null };
      },
      upload: async () => undefined,
      sign: async () => ({}),
    };

    const op = (user: string, conversationId: string): OutboxOp => ({
      opId: `op-${user}`,
      type: "sync",
      conversationId,
      title: conversationId,
      upsert: [],
      remove: [],
    });

    await enqueueOps("user-a", [op("a", "conversation-a")], deps);
    await enqueueOps("user-b", [op("b", "conversation-b")], deps);

    const flushA = flushOutbox("user-a", deps);
    // Let account A enter its deliberately delayed network request.
    await Promise.resolve();
    const flushB = flushOutbox("user-b", deps);

    releaseFirst();
    const [resultA, resultB] = await Promise.all([flushA, flushB]);

    expect(resultA.remaining).toBe(0);
    expect(resultB.remaining).toBe(0);
    expect(calls).toContain("conversation-a");
    expect(calls).toContain("conversation-b");
  });
});
