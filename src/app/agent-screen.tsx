import { Icon } from "@/components/icon";
import { useAgentPc } from "@/lib/use-agent-pc";
import {
  getAgentPcVnc,
  startAgentPc,
  stopAgentPcAndWait,
  VORTEX_CONFIGURED,
} from "@/lib/vortex";
import * as Haptics from "expo-haptics";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, MonitorPlay, Play, Square } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { WebView } from "react-native-webview";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function SheetActionButton({
  disabled,
  onPress,
  className,
  children,
}: {
  disabled?: boolean;
  onPress: () => void;
  className: string;
  children: React.ReactNode;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: disabled ? 0.4 : 1,
  }));

  return (
    <AnimatedPressable
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => {
        scale.set(withSpring(0.97, { duration: 150, dampingRatio: 1 }));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, { duration: 280, dampingRatio: 0.82 }));
      }}
      style={animatedStyle}
      className={className}
    >
      {children}
    </AnimatedPressable>
  );
}

/**
 * Live view of the Agent PC. The API only exposes a video relay (no screenshots), so the viewer is
 * loaded in an in-app web view against our own relay instead of handing the user to a third party.
 */
export default function AgentScreen() {
  const params = useLocalSearchParams<{ agentId?: string; open?: string }>();
  const router = useRouter();
  const agentId = params.agentId
    ? Number(params.agentId)
    : null;
  const { running, available, refresh } = useAgentPc(agentId);
  const autoOpenStarted = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [pageLoading, setPageLoading] = useState(true);

  const openScreen = useCallback(async () => {
    if (agentId == null) return;
    setBusy(true);
    setError(null);
    try {
      const vnc = await getAgentPcVnc(agentId);
      const url = vnc.viewer_url ?? vnc.http_url;
      if (!url) throw new Error("No live screen is available yet.");
      setViewerUrl(url);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (caught) {
      setError((caught as Error).message || "Could not open the live screen.");
    } finally {
      setBusy(false);
    }
  }, [agentId]);

  useEffect(() => {
    if (params.open === "1" && running && !autoOpenStarted.current) {
      autoOpenStarted.current = true;
      void openScreen();
    }
  }, [openScreen, params.open, running]);

  const toggleDesktop = useCallback(async () => {
    if (agentId == null) return;
    setBusy(true);
    setError(null);
    try {
      if (running) await stopAgentPcAndWait(agentId);
      else await startAgentPc(agentId);
      await refresh();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (caught) {
      const status = (caught as { status?: number }).status;
      setError(
        status === 409
          ? "This agent has no Agent PC."
          : (caught as Error).message || "Could not change the desktop state.",
      );
    } finally {
      setBusy(false);
    }
  }, [agentId, refresh, running]);

  if (viewerUrl) {
    return (
      <Animated.View
        entering={FadeIn.duration(220)}
        exiting={FadeOut.duration(180)}
        className="flex-1 bg-black"
      >
        <Stack.Screen
          options={{
            headerLeft: () => (
              <Pressable
                onPress={() => {
                  if (params.open === "1") {
                    if (router.canGoBack()) router.back();
                    else router.replace("/");
                  } else {
                    setViewerUrl(null);
                  }
                }}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={
                  params.open === "1"
                    ? "Back to conversations"
                    : "Back to agent screen controls"
                }
                className="flex-row items-center gap-0.5 pr-4 active:opacity-60"
              >
                <Icon icon={ChevronLeft} className="w-6 h-6 text-foreground" />
                <Text className="text-[17px] font-medium text-foreground">Back</Text>
              </Pressable>
            ),
          }}
        />
        <WebView
          source={{ uri: viewerUrl }}
          style={{ flex: 1, backgroundColor: "#000000" }}
          containerStyle={{ backgroundColor: "#000000" }}
          originWhitelist={["*"]}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          allowsBackForwardNavigationGestures
          mediaPlaybackRequiresUserAction={false}
          setSupportMultipleWindows={false}
          onLoadStart={() => setPageLoading(true)}
          onLoadEnd={() => setPageLoading(false)}
          renderLoading={() => <View />}
          startInLoadingState
          onError={() => {
            setViewerUrl(null);
            setError("The live screen stopped responding.");
          }}
        />
        {pageLoading ? (
          <Animated.View
            entering={FadeIn.duration(140)}
            exiting={FadeOut.duration(200)}
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#000000",
            }}
          >
            <ActivityIndicator />
          </Animated.View>
        ) : null}
      </Animated.View>
    );
  }

  const disabled =
    !VORTEX_CONFIGURED || agentId == null || (!available && !running);

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      layout={LinearTransition.springify().damping(28).stiffness(320)}
      className="flex-1 items-center justify-center gap-4 px-8"
    >
      <View className="w-16 h-16 rounded-full bg-white/10 items-center justify-center">
        {busy ? (
          <ActivityIndicator />
        ) : (
          <Icon icon={MonitorPlay} className="w-7 h-7 text-foreground" />
        )}
      </View>

      <Text className="text-[17px] font-semibold text-foreground">
        {disabled
          ? "No Agent PC"
          : running
            ? "Desktop is running"
            : "Desktop is stopped"}
      </Text>
      <Text className="text-[15px] font-medium text-muted-foreground text-center">
        {disabled
          ? "The live screen is only available for agents with an Agent PC."
          : running
            ? "Watch what the agent is doing, live."
            : "Start the desktop to watch the agent work."}
      </Text>

      {error ? (
        <Animated.Text
          entering={FadeInDown.duration(180)}
          exiting={FadeOut.duration(140)}
          className="text-[13px] text-red-500 text-center"
        >
          {error}
        </Animated.Text>
      ) : null}

      <View className="w-full gap-3 pt-2">
        <SheetActionButton
          disabled={disabled || busy || !running}
          onPress={openScreen}
          className="h-12 rounded-full bg-foreground items-center justify-center active:opacity-80"
        >
          <Text className="text-[17px] font-semibold text-background">
            Open live screen
          </Text>
        </SheetActionButton>

        <SheetActionButton
          disabled={disabled || busy}
          onPress={toggleDesktop}
          className="h-12 rounded-full bg-white/10 flex-row items-center justify-center gap-2 active:opacity-80"
        >
          <Icon
            icon={running ? Square : Play}
            className="w-4 h-4 text-foreground"
          />
          <Text className="text-[17px] font-semibold text-foreground">
            {running ? "Stop desktop" : "Start desktop"}
          </Text>
        </SheetActionButton>
      </View>
    </Animated.View>
  );
}
