type TypingSignal = { userId: string; until: number };

type TypingGlobal = typeof globalThis & {
  __theliemsStrangerTyping?: Map<string, TypingSignal>;
};

const globalStore = globalThis as TypingGlobal;

function store(): Map<string, TypingSignal> {
  if (!globalStore.__theliemsStrangerTyping) globalStore.__theliemsStrangerTyping = new Map();
  return globalStore.__theliemsStrangerTyping;
}

function key(sessionId: string, userId: string): string {
  return `${sessionId}:${userId}`;
}

export function setStrangerTyping(sessionId: string, userId: string, typing: boolean, now = Date.now()): void {
  const map = store();
  if (typing) map.set(key(sessionId, userId), { userId, until: now + 2_500 });
  else map.delete(key(sessionId, userId));
}

export function isStrangerPartnerTyping(sessionId: string, viewerId: string, now = Date.now()): boolean {
  const map = store();
  let active = false;
  for (const [entryKey, signal] of map) {
    if (!entryKey.startsWith(`${sessionId}:`)) continue;
    if (signal.until <= now) {
      map.delete(entryKey);
      continue;
    }
    if (signal.userId !== viewerId) active = true;
  }
  return active;
}

export function clearStrangerTyping(sessionId: string): void {
  const map = store();
  for (const entryKey of map.keys()) if (entryKey.startsWith(`${sessionId}:`)) map.delete(entryKey);
}
