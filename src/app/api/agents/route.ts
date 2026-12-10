import { cookies } from "next/headers";
import { deskCookie, sessionIsValid } from "@/lib/gate";

const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  const jar = await cookies();
  if (!sessionIsValid(jar.get(deskCookie)?.value)) {
    return Response.json({ error: "Locked" }, { status: 401, headers });
  }
  const token = process.env.ORBIT_AGENTS_READ_TOKEN;
  if (!token && process.env.VERCEL_ENV === "preview" && process.env.ORBIT_AGENTS_PREVIEW_DATA) {
    const sample = JSON.parse(process.env.ORBIT_AGENTS_PREVIEW_DATA);
    return Response.json({ ...sample, demo: true }, { headers });
  }
  if (!token || token.length < 32) {
    return Response.json({ error: "De koppeling met Orbit Taken is nog niet ingesteld." }, { status: 503, headers });
  }

  try {
    const source = process.env.ORBIT_AGENTS_SOURCE_URL || "https://orbit-ten-bice.vercel.app";
    const response = await fetch(new URL("/api/agent-overview", source), {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("Source unavailable");
    const data = await response.json();
    if (!Array.isArray(data?.tasks) || !data.observed) throw new Error("Invalid overview");
    return Response.json(data, { headers });
  } catch {
    return Response.json({ error: "Het ophalen van de taken is mislukt." }, { status: 502, headers });
  }
}
