import assert from "node:assert/strict";
import { test } from "node:test";
import { MOBILE_KINDS } from "./mobileCards.ts";
import { cardGroups } from "./mobileConfigChoices.ts";

test("the gallery lists every card kind exactly once", () => {
  const listed = cardGroups().flatMap((g) => g.kinds);
  assert.deepEqual([...listed].sort(), [...MOBILE_KINDS].sort());
});
