import assert from "node:assert/strict";
import test from "node:test";
import { hashPin, verifyPin } from "../lib/security.ts";

test("PIN hashes only verify the matching value", () => {
  const hash = hashPin("246810");
  assert.match(hash, /^[a-f\d]{32}:[a-f\d]{128}$/i);
  assert.equal(verifyPin("246810", hash), true);
  assert.equal(verifyPin("000000", hash), false);
  assert.equal(verifyPin("246810", "malformed"), false);
});
