import { useState, useEffect } from "react";
import { listEventTypes, type EventType } from "../generated/sdk/index.ts";

export function useEventTypes() {
  const [types, setTypes] = useState<EventType[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    listEventTypes({
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      throwOnError: true,
    })
      .then(({ data }) => setTypes(data))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  return { types, failed, setTypes };
}
