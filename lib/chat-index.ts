/**
 * The local index of a visitor's chats.
 *
 * eve exposes no endpoint that lists sessions, so the client has to remember
 * which session IDs exist. The conversations themselves live server-side; this
 * is only the index of them, which is why losing it loses links rather than
 * transcripts.
 *
 * Everything here takes a `Storage` rather than reaching for `localStorage`
 * directly, so the logic is testable without a browser and so a caller can pass
 * `undefined` during server rendering.
 */

const STORAGE_KEY = "maths-engine:chats:v1";

/** Above this the oldest entries are dropped. `localStorage` is small and fails silently when full. */
export const MAX_CHATS = 100;

const MAX_TITLE_LENGTH = 40;

export type ChatEntry = {
  readonly id: string;
  readonly title: string;
  readonly startedAt: number;
};

/**
 * A chat's title is its opening message, flattened to one line and truncated.
 * No model call: it costs nothing, cannot fail, and for a maths tutor the first
 * message is usually the problem itself.
 */
export function titleFromMessage(message: string): string {
  const oneLine = message.replace(/\s+/g, " ").trim();

  if (oneLine.length === 0) {
    return "New chat";
  }

  return oneLine.length <= MAX_TITLE_LENGTH
    ? oneLine
    : `${oneLine.slice(0, MAX_TITLE_LENGTH).trimEnd()}…`;
}

/** Narrow an unknown parsed value to a chat entry, discarding anything malformed. */
function asChatEntry(value: unknown): ChatEntry | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.id !== "string" || candidate.id.length === 0) return null;
  if (typeof candidate.title !== "string" || candidate.title.length === 0) return null;
  const startedAt = typeof candidate.startedAt === "number" ? candidate.startedAt : 0;
  return { id: candidate.id, startedAt, title: candidate.title };
}

/**
 * Every access is wrapped: a private window can throw on `localStorage` rather
 * than returning null, and a missing chat list must never break the chat itself.
 */
export function readChats(storage: Storage | undefined): ChatEntry[] {
  if (!storage) return [];

  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return [];
  }

  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  return parsed
    .map(asChatEntry)
    .filter((entry): entry is ChatEntry => entry !== null)
    .sort((a, b) => b.startedAt - a.startedAt);
}

function write(storage: Storage, chats: readonly ChatEntry[]): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(chats));
  } catch {
    // Quota exceeded, or a browser refusing site data. The list is a
    // convenience; failing to persist it must not surface as an error.
  }
}

/**
 * Record a chat, newest first. Recording an id that is already present is a
 * no-op rather than an update: the stored title came from the conversation's
 * opening message, which is the more useful label.
 */
export function recordChat(storage: Storage | undefined, entry: ChatEntry): void {
  if (!storage) return;

  const existing = readChats(storage);
  if (existing.some((chat) => chat.id === entry.id)) return;

  write(storage, [entry, ...existing].slice(0, MAX_CHATS));
}

export function removeChat(storage: Storage | undefined, id: string): void {
  if (!storage) return;

  const existing = readChats(storage);
  const remaining = existing.filter((chat) => chat.id !== id);
  if (remaining.length === existing.length) return;

  write(storage, remaining);
}

/** `localStorage` where it exists, `undefined` on the server. */
export function browserStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
