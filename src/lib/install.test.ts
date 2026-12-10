import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import manifest from "../app/manifest";

test("Orbit launches as a standalone web app at the desk root", () => {
  const app = manifest();
  assert.equal(app.id, "/");
  assert.equal(app.start_url, "/");
  assert.equal(app.scope, "/");
  assert.equal(app.display, "standalone");
  assert.equal(app.short_name, "Orbit");
  assert.deepEqual(app.icons?.map(({ sizes }) => sizes), ["192x192", "512x512"]);
});

test("manifest icons and the Safari touch icon are opaque PNGs at the declared sizes", async () => {
  const icons = [...(manifest().icons ?? []), { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }];
  for (const { src, sizes, type } of icons) {
    const png = await readFile(new URL(`../../public${src}`, import.meta.url));
    assert.equal(type, "image/png");
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes);
    assert.equal(png[25], 2); // RGB with no transparency
  }
});
