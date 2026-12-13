import { ChatMarkdown } from "@/components/markdown";
import { useActiveAgentTheme } from "@/lib/use-active-agent-theme";
import type { ReactNode } from "react";
import { Text } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  withSpring,
  withTiming,
  type EntryAnimationsValues,
} from "react-native-reanimated";

function messageEntering(_values: EntryAnimationsValues) {
  "worklet";
  return {
    initialValues: {
      opacity: 0,
      transform: [{ translateY: 10 }],
    },
    animations: {
      opacity: withTiming(1, {
        duration: 200,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
      transform: [
        {
          translateY: withSpring(0, {
            duration: 320,
            dampingRatio: 1,
            reduceMotion: ReduceMotion.System,
          }),
        },
      ],
    },
  };
}

/**
 * Wrapper for a single chat message. Styles automatically based on the sender
 * role – both user and assistant messages render as bounded, left/right aligned
 * bubbles.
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
      <Animated.View
        entering={messageEntering}
        className="min-w-0 max-w-[80%] self-end overflow-hidden rounded-3xl px-3 py-2 mb-2 border-continuous"
        style={{ backgroundColor: agentTheme.color }}
      >
        {typeof children === "string" ? (
          <Text
            selectable
            className="text-base font-medium leading-5.5"
            style={{ color: agentTheme.foregroundColor }}
          >
            {children}
          </Text>
        ) : (
          children
        )}
      </Animated.View>
    );
  }

  return (
    <Animated.View
      entering={messageEntering}
      className={
        isStreaming
          ? "min-w-0 max-w-[80%] self-start mb-2"
          : "min-w-0 max-w-[80%] self-start overflow-hidden rounded-3xl bg-secondary px-3 py-2 mb-2 border-continuous"
      }
    >
      {children}
    </Animated.View>
  );
}

/**
 * Renders markdown content for an assistant message. Wraps `<ChatMarkdown />`
 * with appropriate defaults.
 */
export function MessageResponse({ children }: { children: string }) {
  return <ChatMarkdown>{children}</ChatMarkdown>;
}
