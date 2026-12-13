import { useEffect, useState, useSyncExternalStore } from "react";
import { Text } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import type { StreamingStore } from "./streaming-store";

/** How long a freshly appended group of text takes to fade in. */
const GROUP_FADE_MS = 560;
/** How long text stays in the fading group before it is folded into the settled run. */
const GROUP_ROLL_MS = 620;

/**
 * Streaming text is shown as one continuous paragraph: everything that has already arrived is
 * settled, and the newest group of characters fades in over half a second as a single block. No
 * typing cursor and no placeholder dots — the fade is the progress indicator.
 */
export function StreamingMessage({ store }: { store: StreamingStore }) {
  const text = useSyncExternalStore(store.subscribe, store.get);
  const [roll, setRoll] = useState({ settledLen: 0, tailId: 0 });

  // Reset when a new stream starts.
  if (text.length < roll.settledLen) {
    setRoll({ settledLen: 0, tailId: roll.tailId + 1 });
  }

  // Periodically fold the faded tail into the settled prefix so only fresh tokens fade in.
  useEffect(() => {
    const timer = setInterval(() => {
      const latest = store.get();
      setRoll((current) => {
        if (latest.length <= current.settledLen) return current;
        return { settledLen: latest.length, tailId: current.tailId + 1 };
      });
    }, GROUP_ROLL_MS);
    return () => clearInterval(timer);
  }, [store]);

  const settledText = text.slice(0, roll.settledLen);
  const tailText = text.slice(roll.settledLen);

  const bubbleOpacity = useSharedValue(0);
  const hasText = text.length > 0;
  useEffect(() => {
    if (!hasText) {
      bubbleOpacity.set(0);
      return;
    }
    bubbleOpacity.set(
      withTiming(1, {
        duration: 260,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [bubbleOpacity, hasText]);

  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: bubbleOpacity.get(),
  }));

  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.set(0);
    opacity.set(
      withTiming(1, {
        duration: GROUP_FADE_MS,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [opacity, roll.tailId]);

  const tailStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  if (!hasText) return null;

  return (
    <Animated.View
      className={
        process.env.EXPO_OS === "web"
          ? "min-w-0 max-w-[min(80%,56ch)] self-start overflow-hidden wrap-break-word rounded-3xl border border-border/30 bg-linear-to-br from-secondary to-muted px-3 py-1.5 shadow-card"
          : "min-w-0 max-w-full self-start overflow-hidden rounded-3xl bg-secondary px-3 py-2 border-continuous"
      }
      style={bubbleStyle}
    >
      <Text
        className={
          process.env.EXPO_OS === "web"
            ? "text-[13px] font-medium leading-[1.65] text-foreground"
            : "text-base font-medium leading-[22px] text-foreground"
        }
      >
        {settledText}
        <Animated.Text style={tailStyle}>{tailText}</Animated.Text>
      </Text>
    </Animated.View>
  );
}
