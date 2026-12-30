import { expect, test } from "vitest";

import { findLoop } from "@/server/org/hierarchy";

const chart = (pairs: Record<string, string | null>) => new Map(Object.entries(pairs));

test("a normal reporting line has no loop", () => {
  expect(findLoop(chart({ dev: "lead", tester: "lead", lead: "head", head: null }))).toBeNull();
});

test("finds a person managing themselves", () => {
  expect(findLoop(chart({ a: "a" }))).toEqual(["a"]);
});

test("finds a long loop, without the people outside it", () => {
  expect(findLoop(chart({ outside: "a", a: "b", b: "c", c: "a" }))?.sort()).toEqual(["a", "b", "c"]);
});
