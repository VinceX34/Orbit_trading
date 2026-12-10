import { alertRuntimeSource } from "./alert-runtime";

export const alertWebhookPath = "tradingview-alert";
export const alertWorkflowName = "TradingView";
export const krakenTableId = "RUTyxzyDwwWH97no";

const ids = {
  webhook: "7c1a0a10-0000-4000-8000-000000000001",
  kraken: "7c1a0a10-0000-4000-8000-000000000002",
  bitvavo: "7c1a0a10-0000-4000-8000-000000000003",
  okx: "7c1a0a10-0000-4000-8000-000000000004",
  config: "7c1a0a10-0000-4000-8000-000000000005",
  place: "7c1a0a10-0000-4000-8000-000000000006",
  webhookId: "7c1a0a10-0000-4000-8000-000000000010",
};

export function alertWebhookUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, "")}/webhook/${alertWebhookPath}`;
}

export function alertCode(): string {
  return `${alertRuntimeSource}
const crypto = require("crypto");
const store = $getWorkflowStaticData("global");
const nonce = String(Math.max(Date.now() * 1000, Number(store.nonce || 0) + 1));
store.nonce = Number(nonce) + 10;
function readKeys(nodeName, keyName, secretName, passName) {
  try {
    const row = $(nodeName).first().json || {};
    const key = String(row[keyName] || row.apiKey || "").trim();
    const secret = String(row[secretName] || row.apiSecret || "").trim();
    const passphrase = passName ? String(row[passName] || row.apiPassphrase || "").trim() : "";
    if (!key || !secret || (passName && !passphrase)) return null;
    if (passName) return { key: key, secret: secret, passphrase: passphrase };
    return { key: key, secret: secret };
  } catch (error) {
    return null;
  }
}
const desk = $("Alert Config").first().json || {};
const runtime = createAlertRuntime(crypto);
return runtime.handle($("TradingView").first().json, {
  token: String(desk.token || ""),
  flows: desk.flows || "",
  percents: desk.percents || ""
}, {
  kraken: readKeys("Kraken Keys", "krakenApiKey", "krakenApiSecret"),
  bitvavo: readKeys("Bitvavo Keys", "bitvavoApiKey", "bitvavoApiSecret"),
  okx: readKeys("OKX Keys", "okxApiKey", "okxApiSecret", "okxApiPassphrase")
}, fetch, nonce).then(function (publicResult) { return [{ json: publicResult }]; });
`;
}

type TableIds = { kraken?: string | null; bitvavo?: string | null; okx?: string | null };

function assignment(name: string, value: string | number) {
  return { id: name, name, value, type: typeof value === "number" ? "number" : "string" };
}

function dataTableNode(id: string, name: string, tableId: string, tableName: string, x: number) {
  return {
    id,
    name,
    type: "n8n-nodes-base.dataTable",
    typeVersion: 1.1,
    position: [x, 300],
    executeOnce: true,
    parameters: {
      resource: "row",
      operation: "get",
      returnAll: true,
      dataTableId: { __rl: true, mode: "id", value: tableId, cachedResultName: tableName },
    },
  };
}

function stableJson(value: Record<string, unknown>): string {
  const ordered: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    const inner = value[key];
    if (inner && typeof inner === "object" && !Array.isArray(inner)) {
      const child = inner as Record<string, unknown>;
      const sorted: Record<string, unknown> = {};
      for (const name of Object.keys(child).sort()) sorted[name] = child[name];
      ordered[key] = sorted;
    } else {
      ordered[key] = inner;
    }
  }
  return JSON.stringify(ordered);
}

export function buildAlertWorkflow(input: { token: string; flows: Record<string, string>; percents: Record<string, { openPct: number; closePct: number }>; tables: TableIds }) {
  const nodes: Record<string, unknown>[] = [
    {
      id: ids.webhook,
      name: "TradingView",
      type: "n8n-nodes-base.webhook",
      typeVersion: 2.2,
      position: [240, 300],
      webhookId: ids.webhookId,
      parameters: {
        httpMethod: "POST",
        path: alertWebhookPath,
        authentication: "none",
        responseMode: "onReceived",
        options: {},
      },
    },
  ];
  if (input.tables.kraken) nodes.push(dataTableNode(ids.kraken, "Kraken Keys", input.tables.kraken, "orbit_kraken", 460));
  if (input.tables.bitvavo) nodes.push(dataTableNode(ids.bitvavo, "Bitvavo Keys", input.tables.bitvavo, "orbit_bitvavo", 680));
  if (input.tables.okx) nodes.push(dataTableNode(ids.okx, "OKX Keys", input.tables.okx, "orbit_okx", 900));
  nodes.push(
    {
      id: ids.config,
      name: "Alert Config",
      type: "n8n-nodes-base.set",
      typeVersion: 3.5,
      position: [1120, 300],
      executeOnce: true,
      parameters: {
        mode: "manual",
        includeOtherFields: false,
        assignments: {
          assignments: [
            assignment("token", input.token),
            assignment("flows", stableJson(input.flows)),
            assignment("percents", stableJson(input.percents)),
          ],
        },
      },
    },
    {
      id: ids.place,
      name: "Place Alert",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [1340, 300],
      parameters: { mode: "runOnceForAllItems", language: "javaScript", jsCode: alertCode() },
    },
  );
  const names = nodes.map((node) => String(node.name));
  const connections: Record<string, unknown> = {};
  for (let index = 0; index < names.length - 1; index += 1) {
    const from = names[index];
    const to = names[index + 1];
    if (!from || !to) continue;
    connections[from] = { main: [[{ node: to, type: "main", index: 0 }]] };
  }
  return {
    name: alertWorkflowName,
    nodes,
    connections,
    settings: { executionOrder: "v1", availableInMCP: false },
  };
}

function nodeList(workflow: { nodes?: unknown }): Record<string, unknown>[] {
  if (!Array.isArray(workflow.nodes)) return [];
  return workflow.nodes.flatMap((node) => (node && typeof node === "object" ? [node as Record<string, unknown>] : []));
}

function parametersOf(node: Record<string, unknown> | undefined): Record<string, unknown> {
  const value = node?.parameters;
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function assignmentsOf(node: Record<string, unknown> | undefined): Map<string, string> {
  const group = parametersOf(node).assignments as { assignments?: { name?: string; value?: unknown }[] } | undefined;
  const rows = Array.isArray(group?.assignments) ? group.assignments : [];
  return new Map(rows.map((row) => [String(row.name || ""), String(row.value ?? "")]));
}

function linked(workflow: { connections?: unknown }, from: string, to: string): boolean {
  const connections = workflow.connections;
  if (!connections || typeof connections !== "object") return false;
  const main = (connections as Record<string, { main?: { node?: string }[][] }>)[from]?.main?.[0];
  return Array.isArray(main) && main.some((item) => item?.node === to);
}

export function sameAlertWorkflow(live: { nodes?: unknown; connections?: unknown }, desired: { nodes: Record<string, unknown>[]; connections: Record<string, unknown> }): boolean {
  const liveNodes = new Map(nodeList(live).map((node) => [String(node.name || ""), node]));
  const names = desired.nodes.map((node) => String(node.name || ""));
  for (let index = 0; index < names.length - 1; index += 1) {
    const from = names[index];
    const to = names[index + 1];
    if (!from || !to || !linked(live, from, to)) return false;
  }
  for (const name of ["Kraken Keys", "Bitvavo Keys", "OKX Keys"]) {
    if (names.includes(name) !== liveNodes.has(name)) return false;
  }
  for (const node of desired.nodes) {
    const name = String(node.name || "");
    const found = liveNodes.get(name);
    if (!found) return false;
    if (name === "Place Alert") {
      const liveCode = String(parametersOf(found).jsCode || "").replace(/\r\n/g, "\n");
      const wanted = String(parametersOf(node).jsCode || "").replace(/\r\n/g, "\n");
      if (liveCode !== wanted) return false;
    }
    if (name === "TradingView" && parametersOf(found).path !== alertWebhookPath) return false;
    if (name === "Alert Config") {
      const wanted = assignmentsOf(node);
      const current = assignmentsOf(found);
      for (const key of ["token", "flows", "percents"]) {
        if (current.get(key) !== wanted.get(key)) return false;
      }
    }
    if (found.type === "n8n-nodes-base.dataTable") {
      const liveId = (parametersOf(found).dataTableId as { value?: string } | undefined)?.value;
      const wantedId = (parametersOf(node).dataTableId as { value?: string } | undefined)?.value;
      if (liveId !== wantedId) return false;
    }
  }
  return true;
}
