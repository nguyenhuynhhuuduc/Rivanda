type Release = () => void;

type LockStore = typeof globalThis & {
  __theliemsAuthLocks?: Map<string, Promise<void>>;
};

const globalStore = globalThis as LockStore;

function store(): Map<string, Promise<void>> {
  return (globalStore.__theliemsAuthLocks ??= new Map());
}

/** Serialize credential changes for one account inside a single process. */
export async function withAuthLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const locks = store();
  const previous = locks.get(key) ?? Promise.resolve();
  let release!: Release;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const tail = previous.catch(() => undefined).then(() => gate);
  locks.set(key, tail);
  await previous.catch(() => undefined);
  try {
    return await task();
  } finally {
    release();
    if (locks.get(key) === tail) locks.delete(key);
  }
}
