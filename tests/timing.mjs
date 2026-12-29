import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, cue } from "../src/timing.mjs";
test("multi / translation / seek / empty cue", () => {
  const a = parse("[00:01.1][00:10.02]one\r\n[00:04.000]two\n[00:06.00]"),
    b = parse("[00:01.16]一");
  assert.equal(cue(a, b, 0), "");
  assert.equal(cue(a, b, 1100), "one\n一");
  assert.equal(cue(a, b, 6000), "");
  assert.equal(cue(a, b, 10100), "one");
  assert.equal(cue(a, b, 4100), "two");
});
test("offset and duplicate timestamps", () =>
  assert.deepEqual(parse("[offset:+50]\n[01:01.20]A\n[01:01.2]B"), [
    [61150, "A\nB"],
  ]));
