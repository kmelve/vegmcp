// Small JSON files in the private Vercel Blob store, for copies a fresh function instance can
// answer from (saved-snapshot.ts, last-good.ts). @vercel/blob is imported when it is used, so a
// cold start doesn't load it and the tests can swap the store out.

export interface BlobJson {
  /** The file's JSON, or null when it doesn't exist. */
  read(path: string): Promise<unknown>;
  write(path: string, value: unknown): Promise<void>;
}

const vercelBlob: BlobJson = {
  async read(path) {
    const { get } = await import("@vercel/blob");
    const res = await get(path, { access: "private", useCache: false });
    return res ? JSON.parse(await new Response(res.stream).text()) : null;
  },
  async write(path, value) {
    const { put } = await import("@vercel/blob");
    await put(path, JSON.stringify(value), {
      access: "private",
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: "application/json",
      cacheControlMaxAge: 60,
    });
  },
};

let testStore: BlobJson | null = null;
/** For tests: a store in memory, or null for the real one. */
export function setBlobJsonForTests(store: BlobJson | null) {
  testStore = store;
}

/** The store, or null when none is connected. */
export const blobJson = (): BlobJson | null => testStore ?? (process.env.BLOB_READ_WRITE_TOKEN ? vercelBlob : null);

/** Each deployment environment keeps its own copies, so a preview never writes over what the live site answers from. */
export const envFolder = () => process.env.VERCEL_ENV ?? "local";

/** The file's JSON, or null when there is no store or file, or it can't be read within timeoutMs. Never throws. */
export async function readBlobJson(path: string, timeoutMs: number): Promise<unknown> {
  const store = blobJson();
  if (!store) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const read = store.read(path);
    read.catch(() => undefined); // a read that fails after the time limit has no one left to tell
    return await Promise.race([read, new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), timeoutMs)))]);
  } catch (e) {
    console.error(`${path} unavailable: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
