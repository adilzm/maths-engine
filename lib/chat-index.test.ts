import { beforeEach, describe, expect, it } from "vitest";
import { MAX_CHATS, readChats, recordChat, removeChat, titleFromMessage } from "./chat-index";

/** A Storage stand-in, so the logic is testable without a browser. */
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, value),
  };
}

/** A Storage that throws on every access, as a private window can. */
function hostileStorage(): Storage {
  const boom = () => {
    throw new Error("SecurityError: access denied");
  };
  return {
    get length(): number {
      return boom();
    },
    clear: boom,
    getItem: boom,
    key: boom,
    removeItem: boom,
    setItem: boom,
  };
}

let store: Storage;

beforeEach(() => {
  store = memoryStorage();
});

describe("titleFromMessage", () => {
  it("uses the message as the title", () => {
    expect(titleFromMessage("Differentiate x^2 sin(x)")).toBe("Differentiate x^2 sin(x)");
  });

  it("truncates a long message", () => {
    const title = titleFromMessage("a".repeat(200));
    expect(title.length).toBeLessThanOrEqual(41);
    expect(title.endsWith("…")).toBe(true);
  });

  it("collapses newlines and repeated whitespace onto one line", () => {
    expect(titleFromMessage("solve\n\n  x^2   -  4 = 0")).toBe("solve x^2 - 4 = 0");
  });

  it("falls back for an empty message", () => {
    expect(titleFromMessage("   ")).toBe("New chat");
  });
});

describe("recordChat and readChats", () => {
  it("stores a chat and reads it back", () => {
    recordChat(store, { id: "s1", title: "First", startedAt: 1 });
    expect(readChats(store)).toEqual([{ id: "s1", title: "First", startedAt: 1 }]);
  });

  it("returns newest first", () => {
    recordChat(store, { id: "s1", title: "First", startedAt: 1 });
    recordChat(store, { id: "s2", title: "Second", startedAt: 2 });
    recordChat(store, { id: "s3", title: "Third", startedAt: 3 });
    expect(readChats(store).map((chat) => chat.id)).toEqual(["s3", "s2", "s1"]);
  });

  it("does not duplicate a chat recorded twice", () => {
    recordChat(store, { id: "s1", title: "First", startedAt: 1 });
    recordChat(store, { id: "s1", title: "First again", startedAt: 2 });
    const chats = readChats(store);
    expect(chats).toHaveLength(1);
    // The first title wins: it came from the opening message of the conversation.
    expect(chats[0]?.title).toBe("First");
  });

  it("caps the list and drops the oldest", () => {
    for (let index = 0; index < MAX_CHATS + 10; index += 1) {
      recordChat(store, { id: `s${index}`, title: `Chat ${index}`, startedAt: index });
    }
    const chats = readChats(store);
    expect(chats).toHaveLength(MAX_CHATS);
    // Newest survives, oldest is gone.
    expect(chats[0]?.id).toBe(`s${MAX_CHATS + 9}`);
    expect(chats.some((chat) => chat.id === "s0")).toBe(false);
  });

  it("returns an empty list when nothing is stored", () => {
    expect(readChats(store)).toEqual([]);
  });
});

describe("removeChat", () => {
  it("removes only the named chat", () => {
    recordChat(store, { id: "s1", title: "First", startedAt: 1 });
    recordChat(store, { id: "s2", title: "Second", startedAt: 2 });
    removeChat(store, "s1");
    expect(readChats(store).map((chat) => chat.id)).toEqual(["s2"]);
  });

  it("is a no-op for an unknown id", () => {
    recordChat(store, { id: "s1", title: "First", startedAt: 1 });
    removeChat(store, "nope");
    expect(readChats(store)).toHaveLength(1);
  });
});

describe("corrupt or hostile storage", () => {
  it("ignores a stored value that is not JSON", () => {
    const corrupt = memoryStorage({ "maths-engine:chats:v1": "{not json" });
    expect(readChats(corrupt)).toEqual([]);
  });

  it("ignores a stored value that is JSON but the wrong shape", () => {
    const wrong = memoryStorage({ "maths-engine:chats:v1": '{"chats":"nope"}' });
    expect(readChats(wrong)).toEqual([]);
  });

  it("drops entries missing required fields rather than rendering junk", () => {
    const partial = memoryStorage({
      "maths-engine:chats:v1": JSON.stringify([
        { id: "ok", title: "Fine", startedAt: 2 },
        { title: "No id", startedAt: 1 },
        { id: "no-title", startedAt: 1 },
      ]),
    });
    expect(readChats(partial).map((chat) => chat.id)).toEqual(["ok"]);
  });

  // A private window can throw on access rather than returning null. None of
  // these may propagate: a missing chat list must never break the chat itself.
  it("survives storage that throws on read", () => {
    expect(readChats(hostileStorage())).toEqual([]);
  });

  it("survives storage that throws on write", () => {
    expect(() =>
      recordChat(hostileStorage(), { id: "s1", title: "First", startedAt: 1 }),
    ).not.toThrow();
  });

  it("survives storage that throws on remove", () => {
    expect(() => removeChat(hostileStorage(), "s1")).not.toThrow();
  });

  it("survives no storage at all", () => {
    expect(readChats(undefined)).toEqual([]);
    expect(() => recordChat(undefined, { id: "s1", title: "x", startedAt: 1 })).not.toThrow();
    expect(() => removeChat(undefined, "s1")).not.toThrow();
  });
});
