import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";

import {
  getAgentPc,
  isAgentPcRunning,
  VORTEX_CONFIGURED,
} from "./vortex";

const POLL_INTERVAL = 10_000;

/**
 * Which of the given agents currently have a running Agent PC. The drawer uses this to mark agent
 * rows, so it only polls while the drawer is visible.
 */
export function useRunningPcIds(ids: number[], enabled: boolean) {
  const key = useMemo(() => ids.join(","), [ids]);
  const [running, setRunning] = useState<number[]>([]);

  const refresh = useCallback(async () => {
    if (!enabled || !VORTEX_CONFIGURED || key === "") {
      setRunning([]);
      return;
    }
    const list = key
      .split(",")
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0);

    const results = await Promise.allSettled(list.map((id) => getAgentPc(id)));
    const states = new Map<number, boolean | null>();
    results.forEach((result, index) => {
      const id = list[index];
      if (result.status === "fulfilled") {
        states.set(id, isAgentPcRunning(result.value));
      } else {
        const status =
          typeof result.reason === "object" &&
          result.reason !== null &&
          "status" in result.reason
            ? result.reason.status
            : undefined;
        states.set(
          id,
          status === 409 ? false : null,
        );
      }
    });
    setRunning((current) =>
      list.filter((id) => {
        const status = states.get(id);
        return status === null ? current.includes(id) : status;
      }),
    );
  }, [enabled, key]);

  useEffect(() => {
    let cancelled = false;
    const poll = () => {
      if (!cancelled) void refresh();
    };
    const boot = setTimeout(() => void poll(), 0);
    const timer = setInterval(() => void poll(), POLL_INTERVAL);
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") poll();
    });

    return () => {
      cancelled = true;
      clearTimeout(boot);
      clearInterval(timer);
      subscription.remove();
    };
  }, [refresh]);

  return { runningIds: running, refresh };
}
