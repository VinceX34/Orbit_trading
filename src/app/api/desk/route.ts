import { connection } from "next/server";
import { defaultFlow } from "@/lib/flows";
import { createDeskFlow, loadDesk, removeDeskFlow, runFlow, setAlertPercents, setFlowExchange, setFlowLimit, setFlowPublished } from "@/lib/n8n";

export async function GET() {
  await connection();
  const state = await loadDesk();
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  await connection();
  const body = (await request.json()) as { active?: boolean; run?: boolean; flowId?: string; maxPositions?: number; exchangeId?: string; alertExchangeId?: string; openPct?: number; closePct?: number; createKind?: string; createExchangeId?: string; createName?: string; remove?: boolean };
  const flowId = body.flowId || defaultFlow().id;
  const state = body.createKind
    ? await createDeskFlow(body.createKind, body.createExchangeId, body.createName)
    : body.remove
      ? await removeDeskFlow(flowId)
      : body.alertExchangeId !== undefined
        ? await setAlertPercents(body.alertExchangeId, body.openPct, body.closePct)
        : body.run
          ? await runFlow(flowId)
          : body.maxPositions !== undefined
            ? await setFlowLimit(flowId, body.maxPositions)
            : body.exchangeId !== undefined
              ? await setFlowExchange(flowId, body.exchangeId)
              : await setFlowPublished(flowId, Boolean(body.active));
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}
