import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { themeBoot, themeKey } from "./theme";

function bootTheme(value: string | null, darkSystem: boolean, blocked = false) {
  const dataset: Record<string, string> = {};
  runInNewContext(themeBoot, {
    document: { documentElement: { dataset } },
    localStorage: {
      getItem(key: string) {
        assert.equal(key, themeKey);
        if (blocked) throw new Error("Storage is unavailable");
        return value;
      },
    },
    matchMedia: (query: string) => {
      assert.equal(query, "(prefers-color-scheme: dark)");
      return { matches: darkSystem };
    },
  });
  return dataset;
}

test("the first paint follows the OS by default and ignores unknown saved values", () => {
  assert.deepEqual(bootTheme(null, false), { theme: "light", themeChoice: "system" });
  assert.deepEqual(bootTheme("obsolete", true), { theme: "dark", themeChoice: "system" });
});

test("an explicit theme takes precedence over the OS for the first paint", () => {
  assert.deepEqual(bootTheme("dark", false), { theme: "dark", themeChoice: "dark" });
  assert.deepEqual(bootTheme("light", true), { theme: "light", themeChoice: "light" });
});

test("a storage restriction still allows the first paint to follow the OS", () => {
  assert.deepEqual(bootTheme(null, true, true), { theme: "dark", themeChoice: "system" });
});
