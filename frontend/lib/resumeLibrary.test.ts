import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTIVE_KEY, deleteActive, openAsNew, readLibrary, saveImported, switchTo } from "./resumeLibrary";
import type { Resume } from "../types/resume";

const store = new Map<string, string>();
let full = false;
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (full) throw new Error("QuotaExceeded");
    store.set(k, v);
  },
} as Storage;

const r = (name: string) => ({ id: name, name }) as Resume;
const active = () => JSON.parse(store.get(ACTIVE_KEY)!).name;
const saved = () => readLibrary().map((x) => x.name);

test("resumes are never lost when adding, switching, importing or deleting", () => {
  openAsNew(r("a"), r("b"));
  assert.deepEqual([active(), saved()], ["b", ["a"]]);
  switchTo(r("b-edited"), 0);
  assert.deepEqual([active(), saved()], ["a", ["b-edited"]]);
  saveImported(r("c"));
  assert.deepEqual([active(), saved()], ["c", ["b-edited", "a"]]);
  deleteActive(r("blank"));
  assert.deepEqual([active(), saved()], ["a", ["b-edited"]]);
});

test("full storage fails without touching the active resume", () => {
  full = true;
  assert.throws(() => saveImported(r("d")));
  full = false;
  assert.equal(active(), "a");
});
