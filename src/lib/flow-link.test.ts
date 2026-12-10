import assert from "node:assert/strict";
import test from "node:test";
import { parseExchangeId } from "./flows.ts";

test("only a known exchange id can be linked to a flow", () => {
  assert.equal(parseExchangeId("kraken"), "kraken");
  assert.equal(parseExchangeId("bitvavo"), "bitvavo");
  assert.equal(parseExchangeId("okx"), "okx");
  assert.equal(parseExchangeId("binance"), null);
  assert.equal(parseExchangeId(""), null);
  assert.equal(parseExchangeId(null), null);
});
