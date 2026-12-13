import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import {
  getAgentPc,
  isAgentPcRunning,
  VORTEX_CONFIGURED,
} from "./vortex";

export type AgentPcStatus = {
  /** True only when the desktop is actually up and the live screen can be opened. */
  running: boolean;
  /** False when the API says this agent has no Agent PC (409). */
  available: boolean;
  loading: boolean;
};

const POLL_INTERVAL = 10_000;

/**
 * Watches the Agent PC for an agent. The live-screen button must only exist while the
 * desktop is running, so this polls the documented state endpoint and re-checks whenever the app
 * returns to the foreground.
 */
export function useAgentPc(agentId: number | null) {
  const [status, setStatus] = useState<AgentPcStatus>({
    running: false,
    available: true,
    loading: false,
  });
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    if (!VORTEX_CONFIGURED || agentId == null) {
      setStatus({ running: false, available: true, loading: false });
      return;
    }
    setStatus((current) => ({ ...current, loading: true }));
    try {
      const state = await getAgentPc(agentId);
      if (!mountedRef.current) return;
      const running = isAgentPcRunning(state);
      setStatus({ running, available: true, loading: false });
    } catch (error) {
      if (!mountedRef.current) return;
      const missing = (error as { status?: number }).status === 409;
      setStatus({ running: false, available: !missing, loading: false });
    }
  }, [agentId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    // Deferred so the first poll never sets state during the effect itself.
    const boot = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => void refresh(), POLL_INTERVAL);
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") void refresh();
    });
    return () => {
      clearTimeout(boot);
      clearInterval(timer);
      subscription.remove();
    };
  }, [refresh]);

  return { ...status, refresh };
}
