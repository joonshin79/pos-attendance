import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, verifyPassword } from "../lib/security.ts";

test("password hashes verify matching passwords including punctuation", () => {
  const hash = hashPassword("secure-password!");
  assert.match(hash, /^[a-f\d]{32}:[a-f\d]{128}$/i);
  assert.equal(verifyPassword("secure-password!", hash), true);
  assert.equal(verifyPassword("secure-password", hash), false);
  assert.equal(verifyPassword("malformed", "malformed"), false);
});
