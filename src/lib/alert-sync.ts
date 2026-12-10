import { alertWorkflowName, buildAlertWorkflow, krakenTableId, sameAlertWorkflow } from "./alert-workflow";
import { exchanges, flowById, flows } from "./flows";
import { exchangePercents, flowExchange, flowWorkflowId, saveFlowWorkflowId } from "./store";

type SyncResult = {
  workflowId: string | null;
  published: boolean | null;
  error: string | null;
  notice: string | null;
};

function n8n(path: string, init?: RequestInit): Promise<Response> {
  const base = (process.env.N8N_BASE_URL || "https://vincex34.app.n8n.cloud").replace(/\/$/, "");
  const apiKey = process.env.N8N_API_KEY || "";
  return fetch(`${base}/api/v1${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-N8N-API-KEY": apiKey,
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function rows(body: unknown): Record<string, unknown>[] {
  const record = asRecord(body);
  const data = record?.data;
  if (!Array.isArray(data)) return [];
  return data.flatMap((item) => {
    const row = asRecord(item);
    return row ? [row] : [];
  });
}

function publishedFrom(workflow: Record<string, unknown>): boolean {
  if (typeof workflow.active === "boolean") return workflow.active;
  return Boolean(workflow.activeVersionId);
}

function tableIdFrom(workflow: Record<string, unknown> | null, name: string): string | null {
  const nodes = Array.isArray(workflow?.nodes) ? workflow.nodes : [];
  for (const node of nodes) {
    const row = asRecord(node);
    if (!row || row.name !== name) continue;
    const parameters = asRecord(row.parameters);
    const table = asRecord(parameters?.dataTableId);
    const value = typeof table?.value === "string" ? table.value.trim() : "";
    if (value) return value;
  }
  return null;
}

async function tableIds(live: Record<string, unknown> | null): Promise<{ tables: { kraken: string | null; bitvavo: string | null; okx: string | null }; notice: string | null }> {
  const fallback = {
    kraken: tableIdFrom(live, "Kraken Keys") || krakenTableId,
    bitvavo: tableIdFrom(live, "Bitvavo Keys"),
    okx: tableIdFrom(live, "OKX Keys"),
  };
  const response = await n8n("/data-tables?limit=100");
  if (!response.ok) {
    return {
      tables: fallback,
      notice: response.status === 403 ? "The n8n key cannot list data tables yet. Bitvavo and OKX alerts use those tables once the key has dataTable:list." : null,
    };
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  const byName = new Map(rows(body).map((row) => [String(row.name || ""), String(row.id || "")]));
  return {
    tables: {
      kraken: byName.get("orbit_kraken") || fallback.kraken,
      bitvavo: byName.get("orbit_bitvavo") || null,
      okx: byName.get("orbit_okx") || null,
    },
    notice: null,
  };
}

async function republish(workflowId: string): Promise<string | null> {
  let response = await n8n(`/workflows/${workflowId}/publish`, { method: "POST", body: "{}" });
  if (response.status === 404 || response.status === 405) {
    response = await n8n(`/workflows/${workflowId}/activate`, { method: "POST", body: "{}" });
  }
  if (!response.ok) return `The TradingView flow was saved, but the published version did not update (${response.status}).`;
  return null;
}

async function writeWorkflow(workflowId: string, workflow: ReturnType<typeof buildAlertWorkflow>, live: Record<string, unknown>): Promise<Response> {
  const nodes = Array.isArray(live.nodes) ? live.nodes : [];
  const sticky = nodes.filter((node) => asRecord(node)?.type === "n8n-nodes-base.stickyNote");
  const settings = asRecord(live.settings);
  return n8n(`/workflows/${workflowId}`, {
    method: "PUT",
    body: JSON.stringify({
      name: alertWorkflowName,
      nodes: [...workflow.nodes, ...sticky],
      connections: workflow.connections,
      settings: {
        executionOrder: typeof settings?.executionOrder === "string" ? settings.executionOrder : "v1",
        availableInMCP: false,
      },
    }),
  });
}

export async function syncAlertWorkflow(): Promise<SyncResult> {
  const flow = flowById("tradingview");
  if (!flow) return { workflowId: null, published: null, error: "Unknown flow.", notice: null };
  const empty = { workflowId: null, published: null, error: null, notice: null };
  if (!process.env.N8N_API_KEY) return empty;
  const links: Record<string, string> = {};
  for (const item of flows) links[item.id] = await flowExchange(item.id, item.exchangeId, item.maxPositions);
  const percents: Record<string, { openPct: number; closePct: number }> = {};
  for (const exchange of exchanges) percents[exchange.id] = await exchangePercents(exchange.id);
  const token = process.env.TRADINGVIEW_WEBHOOK_TOKEN?.trim() || "";
  const pinned = process.env.TRADINGVIEW_WORKFLOW_ID?.trim() || "";
  const stored = pinned || (await flowWorkflowId(flow.id)) || "";
  let live: Record<string, unknown> | null = null;
  let workflowId = stored;
  if (workflowId) {
    const response = await n8n(`/workflows/${workflowId}`);
    if (response.ok) {
      live = (await response.json()) as Record<string, unknown>;
    } else if (pinned) {
      return { workflowId: null, published: null, error: `Could not fetch TradingView (${response.status}).`, notice: null };
    } else {
      workflowId = "";
    }
  }
  if (!workflowId) {
    const listed = await n8n("/workflows?limit=100");
    if (!listed.ok) return { workflowId: null, published: null, error: `Could not list n8n workflows (${listed.status}).`, notice: null };
    const found = rows(await listed.json()).find((row) => row.name === alertWorkflowName);
    workflowId = found && typeof found.id === "string" ? found.id : "";
    if (workflowId) {
      const response = await n8n(`/workflows/${workflowId}`);
      if (!response.ok) return { workflowId: null, published: null, error: `Could not fetch TradingView (${response.status}).`, notice: null };
      live = (await response.json()) as Record<string, unknown>;
    }
  }
  const tables = await tableIds(live);
  const desired = buildAlertWorkflow({ token, flows: links, percents, tables: tables.tables });
  if (!workflowId) {
    const created = await n8n("/workflows", { method: "POST", body: JSON.stringify(desired) });
    if (!created.ok) return { workflowId: null, published: null, error: `Could not create the TradingView flow (${created.status}). The API key needs workflow:create.`, notice: tables.notice };
    const body = (await created.json()) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) return { workflowId: null, published: null, error: "n8n did not return a TradingView workflow id.", notice: tables.notice };
    await saveFlowWorkflowId(flow.id, id, flow.maxPositions);
    return { workflowId: id, published: false, error: null, notice: tables.notice };
  }
  await saveFlowWorkflowId(flow.id, workflowId, flow.maxPositions);
  const wasOn = live ? publishedFrom(live) : false;
  if (live && sameAlertWorkflow(live, desired)) {
    return { workflowId, published: wasOn, error: null, notice: tables.notice };
  }
  const put = await writeWorkflow(workflowId, desired, live || {});
  if (!put.ok) return { workflowId, published: wasOn, error: `Could not update the TradingView flow (${put.status}).`, notice: tables.notice };
  if (!wasOn) return { workflowId, published: false, error: null, notice: tables.notice };
  const publishError = await republish(workflowId);
  return { workflowId, published: publishError ? wasOn : true, error: publishError, notice: tables.notice };
}
