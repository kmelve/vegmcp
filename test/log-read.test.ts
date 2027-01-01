import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { forgetReads, LogReadLate, sharedRead } from "../web/src/lib/log-read";

const later = <T>(ms: number, value: T) => new Promise<T>((r) => setTimeout(() => r(value), ms));
afterEach(forgetReads);

test("pages that ask for the same thing at once share one read, and the answer is kept", async () => {
  let reads = 0;
  const read = () => { reads++; return later(20, "rows"); };
  const got = await Promise.all(Array.from({ length: 500 }, () => sharedRead("a", read, 1000)));
  assert.ok(got.every((v) => v === "rows"));
  await sharedRead("a", read, 1000);
  assert.equal(reads, 1);
  await sharedRead("b", read, 1000);
  assert.equal(reads, 2, "another pass is its own read");
});

test("a page stops waiting at its limit, and the read goes on for the next page", async () => {
  let reads = 0;
  const read = () => { reads++; return later(60, "rows"); };
  await assert.rejects(sharedRead("a", read, 10), LogReadLate);
  await assert.rejects(sharedRead("a", read, 10), LogReadLate);
  await later(70, null);
  assert.equal(await sharedRead("a", read, 10), "rows");
  assert.equal(reads, 1);
});

test("a failed read isn't kept, and an earlier answer is used in its place", async () => {
  await assert.rejects(sharedRead("a", async () => { throw new Error("down"); }, 100), /down/);
  assert.equal(await sharedRead("a", async () => "first", 100, 0), "first");
  assert.equal(await sharedRead("a", async () => { throw new Error("down"); }, 100, 0), "first");
  assert.equal(await sharedRead("a", async () => "second", 100, 0), "second");
});

test("a read that throws before it starts is a failed read, not a broken page", async () => {
  await assert.rejects(sharedRead("a", () => { throw new Error("no"); }, 100), /no/);
  assert.equal(await sharedRead("a", async () => 1, 100), 1);
});
