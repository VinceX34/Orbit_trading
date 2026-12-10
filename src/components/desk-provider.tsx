"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { usePathname } from "next/navigation";
import type { DeskState } from "@/lib/types";

type DeskApi = {
  state: DeskState | null;
  busyFlow: string | null;
  refreshing: boolean;
  connectionError: string | null;
  refresh: () => Promise<void>;
  setFlow: (flowId: string, active: boolean) => Promise<void>;
  runFlow: (flowId: string) => Promise<void>;
  setLimit: (flowId: string, maxPositions: number) => Promise<void>;
  setExchange: (flowId: string, exchangeId: string) => Promise<void>;
  setPercents: (exchangeId: string, openPct: number, closePct: number) => Promise<void>;
  startFlow: (kind: "orbit" | "alert", exchangeId: string, name: string) => Promise<void>;
  removeFlow: (flowId: string) => Promise<void>;
};

const DeskContext = createContext<DeskApi | null>(null);

const offlineMessage = "You’re offline. Reconnect to see balances and orders.";
const readError = "Could not reach Orbit. Refresh to reload balances and orders.";
const writeError = "Could not confirm the change. Refresh to check the current status before trying again.";

export function DeskProvider({ children }: { children: ReactNode }) {
  const tradingPage = usePathname() !== "/agents";
  const [state, setState] = useState<DeskState | null>(null);
  const [busyFlow, setBusyFlow] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const activity = useRef({
    revision: 0,
    read: null as { controller: AbortController; done: Promise<void> } | null,
    writing: false,
  });

  const invalidate = useCallback((message: string | null) => {
    const request = activity.current;
    request.revision++;
    request.read?.controller.abort();
    request.read = null;
    setState(null);
    setConnectionError(message);
  }, []);

  const reload = useCallback(async () => {
    if (!navigator.onLine) {
      invalidate(offlineMessage);
      return;
    }
    const request = activity.current;
    if (request.writing || document.visibilityState === "hidden") return;
    if (request.read) return request.read.done;

    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      if (request.read?.controller === controller) invalidate(navigator.onLine ? readError : offlineMessage);
    }, 45000);
    const done = (async () => {
      try {
        const response = await fetch("/api/desk", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          invalidate(null);
          window.location.replace("/login?reauth=1");
          return;
        }
        if (!response.ok) throw new Error("Desk not available");
        const nextState = (await response.json()) as DeskState;
        if (controller.signal.aborted) return;
        setState(nextState);
        setConnectionError(null);
      } catch {
        if (!controller.signal.aborted) invalidate(navigator.onLine ? readError : offlineMessage);
      } finally {
        window.clearTimeout(timeout);
        if (request.read?.controller === controller) request.read = null;
      }
    })();
    request.read = { controller, done };
    return done;
  }, [invalidate]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await reload();
    } finally {
      setRefreshing(false);
    }
  }, [reload]);

  useEffect(() => {
    if (!tradingPage) return;
    const resume = () => { void reload(); };
    // Drop private data before Safari can freeze or snapshot the document.
    const suspend = () => flushSync(() => invalidate(navigator.onLine ? null : offlineMessage));
    const offline = () => flushSync(() => invalidate(offlineMessage));
    const visibility = () => document.visibilityState === "hidden" ? suspend() : resume();
    const restored = (event: PageTransitionEvent) => { if (event.persisted) resume(); };
    window.addEventListener("offline", offline);
    window.addEventListener("online", resume);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", restored);
    document.addEventListener("visibilitychange", visibility);
    const timer = window.setTimeout(resume, 0);
    const poll = window.setInterval(resume, 20000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(poll);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", resume);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", restored);
      document.removeEventListener("visibilitychange", visibility);
      invalidate(null);
    };
  }, [invalidate, reload, tradingPage]);

  async function send(flowId: string, body: { active?: boolean; run?: boolean; maxPositions?: number; exchangeId?: string; alertExchangeId?: string; openPct?: number; closePct?: number; createKind?: "orbit" | "alert"; createExchangeId?: string; createName?: string; remove?: boolean }) {
    const request = activity.current;
    if (request.writing || !state || document.visibilityState === "hidden") return;
    if (!navigator.onLine) {
      invalidate(offlineMessage);
      return;
    }

    // An older poll must not overwrite the response to a newer action.
    request.read?.controller.abort();
    request.read = null;
    const revision = request.revision;
    request.writing = true;
    setBusyFlow(flowId);
    try {
      const response = await fetch("/api/desk", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flowId, ...body }),
      });
      if (revision !== request.revision) return;
      if (response.status === 401) {
        invalidate(null);
        window.location.replace("/login?reauth=1");
        return;
      }
      if (!response.ok) throw new Error("Desk action not confirmed");
      const nextState = (await response.json()) as DeskState;
      if (revision === request.revision) setState(nextState);
    } catch {
      if (revision === request.revision) invalidate(navigator.onLine ? writeError : offlineMessage);
    } finally {
      request.writing = false;
      setBusyFlow(null);
    }
  }

  const api: DeskApi = {
    state,
    busyFlow,
    refreshing,
    connectionError,
    refresh,
    setFlow: (flowId, active) => send(flowId, { active }),
    runFlow: (flowId) => send(flowId, { run: true }),
    setLimit: (flowId, maxPositions) => send(flowId, { maxPositions }),
    setExchange: (flowId, exchangeId) => send(flowId, { exchangeId }),
    setPercents: (exchangeId, openPct, closePct) => send(`pct-${exchangeId}`, { alertExchangeId: exchangeId, openPct, closePct }),
    startFlow: (kind, exchangeId, name) => send("create", { createKind: kind, createExchangeId: exchangeId, createName: name }),
    removeFlow: (flowId) => send(flowId, { remove: true }),
  };

  return <DeskContext.Provider value={api}>{children}</DeskContext.Provider>;
}

export function useDesk(): DeskApi {
  const value = useContext(DeskContext);
  if (!value) throw new Error("useDesk must be used inside the desk.");
  return value;
}
