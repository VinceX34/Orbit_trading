export type Exchange = {
  id: string;
  name: string;
  quote: string;
};

export type TradeFlow = {
  id: string;
  name: string;
  exchangeId: string;
  kind: "orbit" | "alert";
  engine: "n8n";
  workflowIdEnv: "N8N_WORKFLOW_ID" | "TRADINGVIEW_WORKFLOW_ID" | null;
  webhookPath: string;
  tokenEnv: "ORBIT_RUN_TOKEN" | "TRADINGVIEW_WEBHOOK_TOKEN";
  summary: string;
  maxPositions: number;
  seed: boolean;
};

export const exchanges: Exchange[] = [
  { id: "kraken", name: "Kraken", quote: "USDC" },
  { id: "bitvavo", name: "Bitvavo", quote: "EUR" },
  { id: "okx", name: "OKX", quote: "USDC" },
];

export const flowCap = 8;

export function summaryFor(kind: "orbit" | "alert"): string {
  if (kind === "alert") return "TradingView alerts. A buy spends the open percent of total wealth. A sell closes the close percent of that coin.";
  return "Hourly book review and hunt on ten USDC pairs.";
}

export const flows: TradeFlow[] = [
  {
    id: "orbit-kraken",
    name: "Orbit",
    exchangeId: "kraken",
    kind: "orbit",
    engine: "n8n",
    workflowIdEnv: "N8N_WORKFLOW_ID",
    webhookPath: "orbit-run-now",
    tokenEnv: "ORBIT_RUN_TOKEN",
    summary: summaryFor("orbit"),
    maxPositions: 3,
    seed: true,
  },
  {
    id: "tradingview",
    name: "TradingView",
    exchangeId: "bitvavo",
    kind: "alert",
    engine: "n8n",
    workflowIdEnv: "TRADINGVIEW_WORKFLOW_ID",
    webhookPath: "tradingview-alert",
    tokenEnv: "TRADINGVIEW_WEBHOOK_TOKEN",
    summary: summaryFor("alert"),
    maxPositions: 3,
    seed: true,
  },
];

export const pairSymbol: Record<string, string> = {
  XBTUSDC: "BTC",
  ETHUSDC: "ETH",
  SOLUSDC: "SOL",
  XRPUSDC: "XRP",
  ADAUSDC: "ADA",
  XDGUSDC: "DOGE",
  LINKUSDC: "LINK",
  AVAXUSDC: "AVAX",
  DOTUSDC: "DOT",
  LTCUSDC: "LTC",
};

export function flowById(id: string): TradeFlow | undefined {
  return flows.find((flow) => flow.id === id);
}

export function exchangeById(id: string): Exchange | undefined {
  return exchanges.find((exchange) => exchange.id === id);
}

export function parseExchangeId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return exchanges.some((exchange) => exchange.id === value) ? value : null;
}

export function defaultFlow(): TradeFlow {
  const flow = flows[0];
  if (!flow) throw new Error("No trade flow is registered.");
  return flow;
}

export function isSeedFlow(id: string): boolean {
  return flows.some((flow) => flow.id === id);
}

export function parseFlowKind(value: unknown): "orbit" | "alert" | null {
  return value === "orbit" || value === "alert" ? value : null;
}

export function parseFlowName(value: unknown, fallback: string): string | null {
  const text = value === undefined || value === null || String(value).trim() === "" ? fallback : String(value).trim().replace(/\s+/g, " ");
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$/.test(text)) return null;
  return text;
}

export function nextFlowName(kind: "orbit" | "alert", names: string[]): string {
  const base = kind === "alert" ? "TradingView" : "Orbit";
  const taken = new Set(names.map((name) => name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let number = 2; number < 100; number += 1) {
    const candidate = `${base} ${number}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${base} 100`;
}

export function newFlowId(kind: "orbit" | "alert"): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return kind === "alert" ? `tv-${hex}` : `ob-${hex}`;
}

export function webhookPathFor(id: string, kind: "orbit" | "alert"): string {
  if (id === "tradingview") return "tradingview-alert";
  if (id === "orbit-kraken") return "orbit-run-now";
  return kind === "alert" ? id : `run-${id}`;
}

export function customFlow(input: { id: string; name: string; kind: "orbit" | "alert"; exchangeId: string; maxPositions?: number; webhookPath?: string }): TradeFlow {
  return {
    id: input.id,
    name: input.name,
    exchangeId: input.exchangeId,
    kind: input.kind,
    engine: "n8n",
    workflowIdEnv: null,
    webhookPath: input.webhookPath || webhookPathFor(input.id, input.kind),
    tokenEnv: input.kind === "alert" ? "TRADINGVIEW_WEBHOOK_TOKEN" : "ORBIT_RUN_TOKEN",
    summary: summaryFor(input.kind),
    maxPositions: input.maxPositions ?? 3,
    seed: false,
  };
}
