import test from "node:test";
import assert from "node:assert/strict";
import { clampSidebarWidth, SIDEBAR_WIDTH_MAX, SIDEBAR_WIDTH_MIN } from "@/lib/ui";

test("clampSidebarWidth keeps the sidebar inside its usable bounds", () => {
  assert.equal(clampSidebarWidth(SIDEBAR_WIDTH_MIN - 40), SIDEBAR_WIDTH_MIN);
  assert.equal(clampSidebarWidth(SIDEBAR_WIDTH_MAX + 40), SIDEBAR_WIDTH_MAX);
  assert.equal(clampSidebarWidth(320), 320);
});
