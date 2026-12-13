import {
  clearVortexDiagnostics,
  getVortexDiagnosticsSnapshot,
  refreshVortexDiagnostics,
  subscribeToVortexDiagnostics,
  type VortexDiagnosticEntry,
} from "@/lib/vortex-diagnostics";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from "react-native";

function formatEntries(entries: VortexDiagnosticEntry[]) {
  return entries.map((entry) => JSON.stringify(entry)).join("\n");
}

function formatVisibleDetails(details: Record<string, unknown>) {
  return JSON.stringify(details, null, 2).replace(/\S{64,}/g, (token) => {
    const chunks = token.match(/.{1,60}/g);
    return chunks ? chunks.join("\n    ") : token;
  });
}

export default function VortexDiagnosticsScreen() {
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const entries = useSyncExternalStore(
    subscribeToVortexDiagnostics,
    getVortexDiagnosticsSnapshot,
    getVortexDiagnosticsSnapshot,
  );
  const refresh = useCallback(() => {
    setActionMessage(null);
    void refreshVortexDiagnostics().catch((error: unknown) => {
      console.error("Could not load Vortex diagnostic logs.", error);
      setActionMessage("Could not load diagnostic logs.");
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void refreshVortexDiagnostics().catch((error: unknown) => {
      console.error("Could not load Vortex diagnostic logs.", error);
      if (!cancelled) setActionMessage("Could not load diagnostic logs.");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const share = useCallback(async () => {
    const text = formatEntries(entries);
    try {
      if (Platform.OS === "web") {
        if (!navigator.clipboard?.writeText) {
          throw new Error("Clipboard access is unavailable in this browser.");
        }
        await navigator.clipboard.writeText(text);
        setActionMessage("Logs copied to clipboard.");
      } else {
        await Share.share({ title: "Vortex diagnostics", message: text });
      }
    } catch (error) {
      console.error("Could not share Vortex diagnostic logs.", error);
      setActionMessage(
        error instanceof Error ? error.message : "Could not share logs.",
      );
    }
  }, [entries]);

  const clear = useCallback(() => {
    setActionMessage(null);
    void clearVortexDiagnostics()
      .then(() => setActionMessage("Logs cleared."))
      .catch((error: unknown) => {
        console.error("Could not clear Vortex diagnostic logs.", error);
        setActionMessage("Could not clear diagnostic logs.");
      });
  }, []);

  return (
    <View className="flex-1 min-w-0 bg-background">
      <View className="flex-row gap-2 px-4 py-3">
        <Pressable
          onPress={refresh}
          className="min-w-0 flex-1 items-center rounded-full bg-muted px-2 py-3 active:bg-accent"
        >
          <Text className="text-center text-xs font-semibold text-foreground">
            Refresh
          </Text>
        </Pressable>
        <Pressable
          onPress={() => void share()}
          disabled={entries.length === 0}
          className="min-w-0 flex-1 items-center rounded-full bg-foreground px-2 py-3 active:opacity-80 disabled:opacity-40"
        >
          <Text className="text-center text-xs font-semibold text-background">
            Share logs
          </Text>
        </Pressable>
        <Pressable
          onPress={clear}
          disabled={entries.length === 0}
          className="min-w-0 flex-1 items-center rounded-full bg-muted px-2 py-3 active:bg-accent disabled:opacity-40"
        >
          <Text className="text-center text-xs font-semibold text-foreground">
            Clear
          </Text>
        </Pressable>
      </View>
      <Text className="px-5 pb-2 text-sm text-muted-foreground">
        {entries.length} recent diagnostic events. Clear, reproduce the issue,
        then share these logs.
      </Text>
      {actionMessage ? (
        <Text className="px-5 pb-2 text-sm text-muted-foreground">
          {actionMessage}
        </Text>
      ) : null}
      <ScrollView className="min-w-0 flex-1">
        <View className="w-full min-w-0 gap-3 px-5 pb-8">
          {entries.length > 0 ? (
            entries.map((entry, index) => (
              <View
                key={`${entry.timestamp}-${index}`}
                className="w-full min-w-0 rounded-xl bg-muted p-3"
              >
                <Text
                  selectable
                  className="text-xs text-muted-foreground"
                >
                  {entry.timestamp} · {entry.scope}
                </Text>
                <Text
                  selectable
                  className="mt-1 text-sm font-medium text-foreground"
                >
                  {entry.message}
                </Text>
                <Text
                  selectable
                  className="mt-1 w-full font-mono text-xs text-muted-foreground"
                >
                  {formatVisibleDetails(entry.details)}
                </Text>
              </View>
            ))
          ) : (
            <Text className="text-sm text-muted-foreground">
              No diagnostics yet. Reproduce the issue, then refresh.
            </Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
