import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { canSaveFavorites, parseFavorites, readFavorites, setFavorite } from "../components/favorites.ts";

/** Stands in for the browser's storage. */
class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const useStorage = (storage: object) => Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });

beforeEach(() => {
  useStorage(new MemoryStorage());
});

// protects=the site opens with any stored value; fails_when=a broken value throws or shows wrong ids; no_claim=none beyond protects
test("a broken stored value counts as no favorites, and a repeated tool counts once", () => {
  // Act
  const broken = [null, "", "{", "null", '"zod"', '{"zod":true}', '["zod",1]'].map(parseFavorites);
  const repeated = parseFavorites('["zod","swr","zod"]');

  // Assert
  assert.deepEqual(broken, [[], [], [], [], [], [], []]);
  assert.deepEqual(repeated, ["zod", "swr"]);
});

// protects=the newest favorite comes first and a removed one is gone; fails_when=order or membership is wrong; no_claim=an in-memory object stands in for localStorage
test("the newest favorite comes first, and saving a tool again moves it to the front", () => {
  // Act
  setFavorite("zod", true);
  setFavorite("swr", true);
  setFavorite("axios", true);
  setFavorite("swr", false);
  const isStored = setFavorite("zod", true);

  // Assert
  assert.equal(isStored, true);
  assert.deepEqual(readFavorites(), ["zod", "axios"]);
});

// protects=no heart is offered where nothing can be saved; fails_when=blocked storage throws or looks usable; no_claim=a throwing object stands in for a browser's privacy setting
test("a browser that blocks storage is noticed without an error", () => {
  // Arrange
  const refuse = () => { throw new DOMException("The operation is insecure.", "SecurityError"); };
  const canSaveBefore = canSaveFavorites();
  useStorage({ getItem: refuse, setItem: refuse, removeItem: refuse });

  // Act
  const canSaveWhenBlocked = canSaveFavorites();
  const favorites = readFavorites();
  const isStored = setFavorite("zod", true);

  // Assert
  assert.equal(isStored, false);
  assert.equal(canSaveBefore, true);
  assert.equal(canSaveWhenBlocked, false);
  assert.deepEqual(favorites, []);
});
