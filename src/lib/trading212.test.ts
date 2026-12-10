import assert from "node:assert/strict";
import test from "node:test";
import { createTrading212Reader, ecbRates } from "./trading212";
import { assembleWealth, emptyWealth } from "./wealth";

const credentials = { TRADING212_CREDENTIALS: "fixture-key:fixture:secret" };
const rate = Promise.resolve({ eurPerUsdc: 0.8, source: "Kraken" as const });
const today = new Date().toISOString().slice(0, 10);
const fx = `<Cube time='${today}'><Cube currency='GBP' rate='0.8'/><Cube currency='USD' rate='1.25'/></Cube>`;
const summary = { id: 1, currency: "GBP", cash: { availableToTrade: 80, inPies: 0, reservedForOrders: 0 }, totalValue: 400 };
const position = {
  instrument: { currency: "USD", ticker: "AAPL_US_EQ" },
  quantity: 2.5,
  currentPrice: 220,
  walletImpact: { currency: "GBP", currentValue: 320 },
};

function fixture(balance: unknown = summary, holdings: unknown = [position], xml = fx) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const mock: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    const body = url.endsWith("/account/summary") ? balance : url.endsWith("/positions") ? holdings : url.endsWith("eurofxref-daily.xml") ? xml : null;
    if (body instanceof Error) throw body;
    if (body instanceof Response) return body.clone();
    return typeof body === "string" ? new Response(body) : Response.json(body);
  };
  return { calls, read: createTrading212Reader(mock) };
}

test("no credentials leave the broker disabled; malformed preferences fail closed even with a fallback", async () => {
  const { calls, read } = fixture();
  assert.equal(await read(rate, {}), null);
  assert.equal(await read(rate, { TRADING212_ENV: "demo" }), null);
  const keyOnly = await read(rate, { TRADING212_API_KEY: "fixture-key" });
  assert.match(keyOnly!.error!, /both a valid API key and secret/);
  for (const invalid of ["fixture-key", ":fixture-secret", "fixture-key:", "", "broken key:fixture-secret"]) {
    const result = await read(rate, {
      TRADING212_CREDENTIALS: invalid,
      TRADING212_API_KEY: "fallback-key",
      TRADING212_API_SECRET: "fallback-secret",
    });
    assert.match(result!.error!, /TRADING212_CREDENTIALS must contain/);
    assert.doesNotMatch(JSON.stringify(result), /fixture-|fallback-/);
  }
  assert.match((await read(rate, { ...credentials, TRADING212_ENV: "bogus" }))!.error!, /live or demo/);
  assert.deepEqual(calls, []);
});

test("combined credentials override the fallback, keep colons in the secret and use only read endpoints", async () => {
  const { calls, read } = fixture();
  const env = { ...credentials, TRADING212_API_KEY: "fallback", TRADING212_API_SECRET: "unused" };
  const [broker] = await Promise.all([read(rate, env), read(rate, env)]);
  assert.ok(broker);
  const privateCalls = calls.filter((call) => call.url.includes("trading212.com"));
  assert.deepEqual(privateCalls.map((call) => call.url).sort(), [
    "https://live.trading212.com/api/v0/equity/account/summary",
    "https://live.trading212.com/api/v0/equity/positions",
  ]);
  for (const { init } of privateCalls) {
    assert.equal(init?.method, "GET");
    assert.equal(init?.cache, "no-store");
    assert.equal(init?.redirect, "error");
    const auth = new Headers(init?.headers).get("authorization");
    assert.equal(Buffer.from(auth!.slice("Basic ".length), "base64").toString(), "fixture-key:fixture:secret");
  }
  const publicCalls = calls.filter((call) => !call.url.includes("trading212.com"));
  assert.ok(publicCalls.every((call) => !new Headers(call.init?.headers).has("authorization")));
  assert.doesNotMatch(JSON.stringify(broker), /fixture-|fallback|authorization/);
  assert.equal(broker.quote, "GBP");
  assert.equal(broker.broker.availableCash, 80);
  assert.equal(broker.broker.total, 400);
  assert.equal(broker.eur, 500);
  assert.equal(broker.usdc, 625);
  assert.match(broker.source, /ECB reference FX.*Kraken USDC\/EUR/);
  assert.deepEqual(broker.holdings[0], {
    exchangeId: "trading212", symbol: "AAPL_US_EQ", amount: 2.5, side: "long", valueEur: 400, valueUsdc: 500,
    broker: { currency: "GBP", value: 320, priceCurrency: "USD", price: 220 },
  });
});

test("fallback credentials support demo, empty accounts and a real zero without fictitious FX", async () => {
  const { calls, read } = fixture({ currency: "EUR", cash: { availableToTrade: 0 }, totalValue: 0 }, []);
  const result = await read(Promise.resolve(null), {
    TRADING212_API_KEY: "fixture-key", TRADING212_API_SECRET: "fixture-secret", TRADING212_ENV: "demo",
  });
  assert.ok(result?.connected);
  assert.equal(result.broker.mode, "demo");
  assert.equal(result.eur, 0);
  assert.equal(result.usdc, null);
  assert.equal(result.broker.positionsRead, true);
  assert.equal(result.broker.positionsError, null);
  assert.deepEqual(result.holdings, []);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(({ url, init }) => url.startsWith("https://demo.trading212.com/") &&
    new Headers(init?.headers).get("authorization") === `Basic ${Buffer.from("fixture-key:fixture-secret").toString("base64")}`));
});

test("unknown, stale or failed FX preserves native amounts and never treats wallet value as instrument value", async () => {
  assert.equal(ecbRates(fx, Date.parse(today) + 8 * 86400_000), null);
  assert.equal(ecbRates(fx, Date.parse(today) - 86400_000), null);
  const positions = [position, { ...position, instrument: { ...position.instrument, ticker: "MSFT_US_EQ" }, walletImpact: { currentValue: 330 } }];
  for (const xml of [fx.replace("currency='GBP'", "currency='CHF'"), "<Cube time='2000-01-01'><Cube currency='GBP' rate='0.8'/></Cube>", "invalid XML"]) {
    const result = await fixture(summary, positions, xml).read(rate, credentials);
    assert.ok(result?.connected);
    assert.equal(result.broker.total, 400);
    assert.equal(result.eur, null);
    assert.equal(result.usdc, null);
    assert.equal(result.holdings[0]?.broker?.value, 320);
    assert.equal(result.holdings[0]?.valueEur, null);
    assert.equal(result.holdings[1]?.broker?.value, null);
    assert.equal(result.holdings[1]?.valueUsdc, null);
  }
});

test("balance and positions fail independently and provider error bodies or thrown details stay private", async () => {
  const limited = await fixture(summary, new Response("sensitive provider text", { status: 429 })).read(rate, credentials);
  assert.equal(limited?.eur, 500);
  assert.match(limited!.broker.positionsError!, /429/);
  assert.equal(limited!.broker.positionsRead, false);
  assert.doesNotMatch(JSON.stringify(limited), /sensitive provider text/);
  const invalid = await fixture(new Error("provider internals"), [position]).read(rate, credentials);
  assert.match(invalid!.error!, /request failed/);
  assert.equal(invalid!.eur, null);
  assert.equal(invalid!.broker.positionsRead, true);
  assert.equal(invalid!.holdings[0]?.valueEur, 400);
  assert.doesNotMatch(JSON.stringify(invalid), /provider internals/);
  const malformed = await fixture({ currency: "EUR", totalValue: null, cash: {} }, [null]).read(rate, credentials);
  assert.match(malformed!.error!, /invalid response/);
  assert.match(malformed!.broker.positionsError!, /invalid response/);
});

test("portfolio adds live equity once, never demo equity, and retains existing accounts with no broker", async () => {
  const { exchanges } = emptyWealth();
  const inputs = {
    krakenUsdc: 100,
    eurPerUsdc: 0.8,
    bitvavo: { ...exchanges[1], holdings: [] },
    okx: { ...exchanges[2], holdings: [] },
  };
  const live = await fixture().read(rate, credentials);
  const demo = await fixture().read(rate, { ...credentials, TRADING212_ENV: "demo" });
  const unknown = await fixture({ ...summary, currency: "ZZZ" }).read(rate, credentials);
  assert.deepEqual(assembleWealth({ ...inputs, trading212: null }), assembleWealth(inputs));
  assert.equal(assembleWealth({ ...inputs, trading212: live }).eur, 580);
  assert.equal(assembleWealth({ ...inputs, trading212: live }).usdc, 725);
  for (const broker of [demo, unknown]) {
    const state = assembleWealth({ ...inputs, trading212: broker });
    assert.equal(state.eur, 80);
    assert.equal(state.usdc, 100);
    assert.equal(state.exchanges.length, 4);
    assert.equal(state.holdings.length, 1);
    assert.match(state.note, /Trading 212.*(?:demo|unavailable FX)/);
  }
});
