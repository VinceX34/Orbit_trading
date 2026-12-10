import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import {
  assembleWealth,
  bitvavoAccount,
  bitvavoBalances,
  bitvavoEurPerUsdc,
  bitvavoPrices,
  bitvavoSign,
  krakenEurPerUsdc,
  okxAccount,
  okxBalance,
  okxPositions,
  okxSign,
  toEur,
  toUsdc,
} from "./wealth.ts";

test("bitvavo and okx signatures hash the documented preimage", () => {
  const bitvavo = createHmac("sha256", "test-secret").update("1700000000000GET/v2/balance").digest("hex");
  assert.equal(bitvavoSign("test-secret", 1700000000000, "GET", "/v2/balance"), bitvavo);
  const okx = createHmac("sha256", "test-secret").update("2020-12-08T09:08:57.715ZGET/api/v5/account/balance").digest("base64");
  assert.equal(okxSign("test-secret", "2020-12-08T09:08:57.715Z", "GET", "/api/v5/account/balance"), okx);
});

test("public FX readers take the last Kraken price and the Bitvavo USDC-EUR market", () => {
  assert.equal(krakenEurPerUsdc({ result: { USDCZEUR: { c: ["0.921", "12"] } } }), 0.921);
  assert.equal(krakenEurPerUsdc({ error: ["EQuery:Unknown asset pair"] }), null);
  assert.equal(bitvavoEurPerUsdc({ market: "USDC-EUR", price: "0.92" }), 0.92);
  assert.equal(bitvavoEurPerUsdc([{ market: "BTC-EUR", price: "90000" }]), null);
});

test("bitvavo equity adds cash and priced coins and hides dust", () => {
  const balances = bitvavoBalances([
    { symbol: "EUR", available: "1000", inOrder: "5" },
    { symbol: "BTC", available: "0.01", inOrder: "0" },
    { symbol: "DOGE", available: "1", inOrder: "0" },
    { symbol: "USDC", available: "100", inOrder: "0" },
    { symbol: "ETH", available: "1", inOrder: "0" },
  ]);
  const prices = bitvavoPrices([
    { market: "BTC-EUR", price: "50000" },
    { market: "DOGE-EUR", price: "0.2" },
  ]);
  const account = bitvavoAccount({ balances, prices, eurPerUsdc: 0.92 });
  assert.equal(account.eur, 1005 + 500 + 0.2 + 92);
  assert.equal(account.usdc, account.eur / 0.92);
  assert.deepEqual(
    account.holdings.map((row) => row.symbol),
    ["BTC", "USDC", "ETH"],
  );
  const eth = account.holdings.find((row) => row.symbol === "ETH");
  assert.equal(eth?.valueEur, null);
  assert.equal(toEur(null, 0.92), null);
  assert.equal(toUsdc(10, null), null);
});

test("okx equity uses totalEq and keeps spot coins and open contracts", () => {
  const balance = okxBalance({
    code: "0",
    data: [{ totalEq: "1000", details: [{ ccy: "USDT", eq: "100", eqUsd: "100" }, { ccy: "BTC", eq: "0.01", eqUsd: "600" }, { ccy: "DOGE", eq: "1", eqUsd: "0.2" }, { ccy: "LINK", eq: "2", eqUsd: "" }] }],
  });
  assert.ok(balance);
  const positions = okxPositions({
    code: "0",
    data: [
      { instId: "ETH-USDT-SWAP", pos: "-2", posSide: "short", notionalUsd: "400" },
      { instId: "SOL-USDT-SWAP", pos: "0", posSide: "long", notionalUsd: "10" },
    ],
  });
  const account = okxAccount({ totalEq: balance.totalEq, details: balance.details, positions, eurPerUsdc: 0.9 });
  assert.equal(account.usdc, 1000);
  assert.equal(account.eur, 900);
  assert.deepEqual(
    account.holdings.map((row) => `${row.symbol}:${row.side}`),
    ["BTC:spot", "LINK:spot", "ETH:short"],
  );
  assert.equal(okxBalance({ code: "50113", data: [] }), null);
  assert.deepEqual(okxPositions({ code: "50113", data: [{ instId: "BTC-USDT-SWAP", pos: "1" }] }), []);
});

test("the total skips an exchange that has not reported", () => {
  const wealth = assembleWealth({
    eurPerUsdc: 0.9,
    krakenUsdc: 1000,
    bitvavo: { id: "bitvavo", name: "Bitvavo", quote: "EUR", connected: false, source: "Keys not set", eur: null, usdc: null, error: null, holdings: [] },
    okx: {
      id: "okx",
      name: "OKX",
      quote: "USDC",
      connected: true,
      source: "Account · USD as USDC",
      eur: 180,
      usdc: 200,
      error: null,
      holdings: [],
    },
  });
  assert.equal(wealth.eur, 900 + 180);
  assert.equal(wealth.usdc, 1200);
  assert.equal(wealth.note, "Kraken, OKX. Bitvavo not in the total.");
  assert.equal(wealth.exchanges[0]?.source, "Last Orbit round · desk equity");
  assert.equal("holdings" in (wealth.exchanges[1] || {}), false);
});
