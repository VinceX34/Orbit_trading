import assert from "node:assert/strict";
import test from "node:test";
import { flowCap, newFlowId, nextFlowName, parseFlowName, webhookPathFor } from "./flows.ts";
import { copyOrbitWorkflow } from "./orbit-copy.ts";

test("names and webhook paths stay apart", () => {
  assert.equal(nextFlowName("alert", ["TradingView"]), "TradingView 2");
  assert.equal(nextFlowName("orbit", ["Orbit", "Orbit 2"]), "Orbit 3");
  assert.equal(parseFlowName("  Bitvavo desk  ", "TradingView 2"), "Bitvavo desk");
  assert.equal(parseFlowName("", "TradingView 2"), "TradingView 2");
  assert.equal(parseFlowName("nope/slash", "TradingView 2"), null);
  assert.equal(webhookPathFor("tradingview", "alert"), "tradingview-alert");
  assert.equal(webhookPathFor("orbit-kraken", "orbit"), "orbit-run-now");
  assert.equal(webhookPathFor("tv-abcd", "alert"), "tv-abcd");
  assert.equal(webhookPathFor("ob-abcd", "orbit"), "run-ob-abcd");
  assert.equal(newFlowId("alert").startsWith("tv-"), true);
  assert.equal(newFlowId("orbit").startsWith("ob-"), true);
  assert.equal(flowCap, 8);
});

test("an orbit copy keeps the order code and points run now at the new path", () => {
  const live = {
    nodes: [
      { name: "Run Now", type: "n8n-nodes-base.webhook", webhookId: "old", parameters: { path: "orbit-run-now", httpMethod: "POST" } },
      { name: "Risk Gate", type: "n8n-nodes-base.code", parameters: { jsCode: "keep this risk gate" } },
      { name: "Sign Order", type: "n8n-nodes-base.code", parameters: { jsCode: "keep this order" } },
    ],
    connections: { "Run Now": { main: [] } },
    settings: { executionOrder: "v1", availableInMCP: false },
    staticData: { global: { positions: { BTC: { side: "long" } } } },
  };
  const copy = copyOrbitWorkflow(live, "Orbit 2", "run-ob-abcd", "new-hook");
  assert.ok(copy);
  assert.equal(copy.name, "Orbit 2");
  assert.equal(copy.nodes[0]?.webhookId, "new-hook");
  assert.equal((copy.nodes[0]?.parameters as { path?: string }).path, "run-ob-abcd");
  assert.equal((copy.nodes[1]?.parameters as { jsCode?: string }).jsCode, "keep this risk gate");
  assert.equal((copy.nodes[2]?.parameters as { jsCode?: string }).jsCode, "keep this order");
  assert.equal("staticData" in copy, false);
  assert.equal((live.nodes[0]?.parameters as { path: string }).path, "orbit-run-now");
  assert.equal(live.nodes[0]?.webhookId, "old");
});
