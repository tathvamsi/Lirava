import test from "node:test";
import assert from "node:assert/strict";
import { CONSENT_PURPOSES, PRIVACY_NOTICE_VERSION, isConsentVersion } from "@/lib/privacy";

test("DPDP consent metadata is versioned and has an explicit purpose list", () => {
  assert.match(PRIVACY_NOTICE_VERSION, /^\d{4}-\d{2}$/);
  assert.ok(CONSENT_PURPOSES.length >= 3);
  assert.equal(isConsentVersion(PRIVACY_NOTICE_VERSION), true);
  assert.equal(isConsentVersion("old"), false);
});
