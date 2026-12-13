import { ChatMarkdown } from "@/components/markdown";
import { useActiveAgentTheme } from "@/lib/use-active-agent-theme";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

/**
 * Web message component matching Vercel chatbot design.
 */
export function Message({
  from,
  children,
  isStreaming = false,
}: {
  from: "user" | "assistant";
  children: ReactNode;
  isStreaming?: boolean;
}) {
  const agentTheme = useActiveAgentTheme();

  if (from === "user") {
    return (
      <View className="flex flex-col items-end gap-2 animate-fade-up">
        <View
          className="min-w-0 max-w-[min(80%,56ch)] overflow-hidden wrap-break-word rounded-3xl border border-border/30 px-3 py-1.5 shadow-card"
          style={{ backgroundColor: agentTheme.color }}
        >
          {typeof children === "string" ? (
            <Text
              selectable
              className="text-[13px] leading-[1.65]"
              style={{ color: agentTheme.foregroundColor }}
            >
              {children}
            </Text>
          ) : (
            children
          )}
        </View>
      </View>
    );
  }

  return (
    <View className="flex flex-row items-start gap-3 animate-fade-up">
      <View className="flex h-5.25 shrink-0 items-center">
        <View className="flex h-7 w-7 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground ring-1 ring-border/50">
          <Text className="text-[11px] text-muted-foreground">AI</Text>
        </View>
      </View>
      <View className="flex min-w-0 flex-1 flex-col gap-2">
        {isStreaming ? (
          children
        ) : (
          <View className="min-w-0 max-w-[min(80%,56ch)] self-start overflow-hidden wrap-break-word rounded-3xl border border-border/30 bg-linear-to-br from-secondary to-muted px-3 py-1.5 shadow-card">
            {children}
          </View>
        )}
      </View>
    </View>
  );
}

/**
 * Renders markdown content for an assistant message.
 */
export function MessageResponse({ children }: { children: string }) {
  return <ChatMarkdown>{children || "..."}</ChatMarkdown>;
}
