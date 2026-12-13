/** Lightweight pub/sub store for streaming text so only the streaming item re-renders. */
export type StreamingStore = {
  scope?: string;
  get: () => string;
  set: (value: string) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createStreamingStore(scope?: string): StreamingStore {
  let text = "";
  const listeners = new Set<() => void>();
  return {
    scope,
    get: () => text,
    set: (value: string) => {
      text = value;
      listeners.forEach((l) => l());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
