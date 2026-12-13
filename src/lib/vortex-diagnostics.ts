import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "vortex.diagnostics.v1";
const MAX_ENTRIES = 300;

export type VortexDiagnosticEntry = {
  timestamp: string;
  scope: string;
  message: string;
  details: Record<string, unknown>;
};

let entries: VortexDiagnosticEntry[] = [];
let loadTask: Promise<void> | null = null;
let persistenceQueue = Promise.resolve();
const listeners = new Set<() => void>();

function sanitizeDetails(details: Record<string, unknown>) {
  const sensitiveKey = /^(authorization|body|content|data|error|password|prompt|reply|text|token)$/i;
  return Object.fromEntries(
    Object.entries(details).map(([key, value]) => {
      if (sensitiveKey.test(key)) return [key, "[redacted]"];
      if (key === "url" && typeof value === "string") {
        try {
          const url = new URL(value);
          return [key, `${url.origin}${url.pathname}`];
        } catch {
          return [key, "[redacted URL]"];
        }
      }
      if (typeof value === "string") return [key, value.slice(0, 500)];
      return [key, value];
    }),
  );
}

function notifyListeners() {
  for (const listener of listeners) listener();
}

function loadEntries() {
  if (!loadTask) {
    loadTask = AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (!Array.isArray(parsed)) {
            throw new Error("Saved Vortex diagnostics have an invalid format.");
          }
          entries = parsed.slice(-MAX_ENTRIES) as VortexDiagnosticEntry[];
        }
        notifyListeners();
      })
      .catch((error: unknown) => {
        loadTask = null;
        throw error;
      });
  }
  return loadTask;
}

export function logVortexDiagnostic(
  scope: string,
  message: string,
  details: Record<string, unknown> = {},
) {
  if (!__DEV__) return;

  const entry: VortexDiagnosticEntry = {
    timestamp: new Date().toISOString(),
    scope,
    message,
    details: sanitizeDetails(details),
  };
  console.info(`[Vortex ${scope}] ${message}`, entry.details);

  persistenceQueue = persistenceQueue
    .then(async () => {
      await loadEntries();
      entries = [...entries, entry].slice(-MAX_ENTRIES);
      notifyListeners();
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    })
    .catch((error: unknown) => {
      console.warn("Could not persist Vortex diagnostic logs.", error);
    });
}

export function subscribeToVortexDiagnostics(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getVortexDiagnosticsSnapshot() {
  return entries;
}

export async function clearVortexDiagnostics() {
  const operation = persistenceQueue.then(async () => {
    await loadEntries();
    entries = [];
    notifyListeners();
    await AsyncStorage.removeItem(STORAGE_KEY);
  });
  persistenceQueue = operation.catch((error: unknown) => {
    console.warn("Could not clear Vortex diagnostic logs.", error);
  });
  await operation;
}

export async function refreshVortexDiagnostics() {
  await loadEntries();
  await persistenceQueue;
  return entries;
}
