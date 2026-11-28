import assert from "node:assert/strict";
import { test } from 'vitest';
import { MOBILE_KINDS } from "@/lib/mobileCards";
import { cardGroups } from "@/lib/mobileConfigChoices";

test("the gallery lists every card kind exactly once", () => {
  const listed = cardGroups().flatMap((g) => g.kinds);
  assert.deepEqual([...listed].sort(), [...MOBILE_KINDS].sort());
});
