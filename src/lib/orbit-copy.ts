function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function isRunNow(node: Record<string, unknown>): boolean {
  const type = String(node.type || "");
  if (!type.includes("webhook")) return false;
  if (node.name === "Run Now") return true;
  const parameters = asRecord(node.parameters);
  return parameters?.path === "orbit-run-now";
}

export function copyOrbitWorkflow(live: Record<string, unknown>, name: string, webhookPath: string, webhookId: string): { name: string; nodes: Record<string, unknown>[]; connections: unknown; settings: { executionOrder: string; availableInMCP: boolean } } | null {
  if (!Array.isArray(live.nodes)) return null;
  const nodes = live.nodes.flatMap((node) => {
    const row = asRecord(node);
    if (!row) return [];
    const copy = JSON.parse(JSON.stringify(row)) as Record<string, unknown>;
    if (!isRunNow(copy)) return [copy];
    const parameters = asRecord(copy.parameters) ?? {};
    parameters.path = webhookPath;
    copy.parameters = parameters;
    copy.webhookId = webhookId;
    return [copy];
  });
  const settings = asRecord(live.settings);
  return {
    name,
    nodes,
    connections: live.connections ?? {},
    settings: {
      executionOrder: typeof settings?.executionOrder === "string" ? settings.executionOrder : "v1",
      availableInMCP: settings?.availableInMCP !== false,
    },
  };
}
