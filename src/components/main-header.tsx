import { getAgentDisplayName } from "@/components/agent";
import { AgentAvatar } from "@/components/agent-avatar";
import { Icon } from "@/components/icon";
import { TouchableGlass } from "@/components/touchable-glass";
import { AppleGlassView } from "@/components/tw";
import { useAgents } from "@/lib/agents-store";
import { useAgentPc } from "@/lib/use-agent-pc";
import { VORTEX_AGENT_THEME } from "@/lib/agent-theme";
import { Link } from "expo-router";
import {
  ChevronRight,
  MonitorPlay,
  PanelLeft,
} from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import Animated, {
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  ZoomIn,
  ZoomOut,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDrawer } from "./drawer-content";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const AVATAR_SIZE = 52;
const NAME_PILL_HEIGHT = 28;
/** How far the name tag tucks under the avatar. */
const NAME_PILL_OVERLAP = 10;
const ACTION_SIZE = 44;
export const NAME_PILL_BOTTOM_OFFSET =
  4 + AVATAR_SIZE - NAME_PILL_OVERLAP + NAME_PILL_HEIGHT;

function AgentIdentity({ agentId }: { agentId: number | null }) {
  const { agents } = useAgents();
  const agent = agents.find((item) => item.id === agentId);
  const agentName = getAgentDisplayName(agent);
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Link href="/model-picker" asChild>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={agentName}
        onPressIn={() => {
          scale.set(
            withSpring(0.95, {
              duration: 140,
              dampingRatio: 1,
              reduceMotion: ReduceMotion.System,
            }),
          );
        }}
        onPressOut={() => {
          scale.set(
            withSpring(1, {
              duration: 280,
              dampingRatio: 0.82,
              reduceMotion: ReduceMotion.System,
            }),
          );
        }}
        style={pressStyle}
        className="items-center active:opacity-85"
      >
        <AgentAvatar
          isMain={agent?.is_main !== false}
          body={agent?.body ?? "bot"}
          theme={agent?.theme ?? VORTEX_AGENT_THEME}
          size={AVATAR_SIZE}
          accessibilityLabel={`${agentName} profile picture`}
        />
        <AppleGlassView
          style={{
            height: NAME_PILL_HEIGHT,
            borderRadius: NAME_PILL_HEIGHT / 2,
            overflow: "hidden",
            marginTop: -NAME_PILL_OVERLAP,
            zIndex: 1,
            position: "relative",
          }}
          className="flex-row items-center justify-center gap-1 pl-3 pr-2"
        >
          <Text className="text-[15px] font-semibold tracking-[-0.15px] text-foreground">
            {agentName}
          </Text>
          <Icon
            icon={ChevronRight}
            className="w-3.5 h-3.5 text-muted-foreground"
          />
        </AppleGlassView>
      </AnimatedPressable>
    </Link>
  );
}

/**
 * The live-screen button only exists while the conversation's Agent PC is running, so it mounts and
 * unmounts with that state instead of sitting there disabled. The slot keeps its size so the
 * identity cluster never shifts.
 */
function AgentScreenButton({ agentId }: { agentId: number | null }) {
  const { running } = useAgentPc(agentId);

  return (
    <Animated.View
      layout={LinearTransition.springify().damping(30).stiffness(320)}
      style={{
        width: ACTION_SIZE,
        height: ACTION_SIZE,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {running ? (
        <Animated.View
          entering={ZoomIn.springify().damping(24).stiffness(320)}
          exiting={ZoomOut.duration(140)}
        >
          <Link
            href={{
              pathname: "/agent-screen",
              params: { agentId: String(agentId) },
            }}
            asChild
          >
            <TouchableGlass
              accessibilityRole="button"
              accessibilityLabel="Watch the agent's screen"
              className="w-11 h-11 rounded-full items-center justify-center"
            >
              <Icon icon={MonitorPlay} className="w-5 h-5 text-foreground" />
            </TouchableGlass>
          </Link>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

export function MainHeader({
  agentId = null,
}: {
  agentId?: number | null;
}) {
  const { openDrawer } = useDrawer();
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: insets.top + 4,
        left: 0,
        right: 0,
        zIndex: 10,
      }}
    >
      <View
        className="flex-row items-start justify-between px-3"
        pointerEvents="box-none"
      >
        <TouchableGlass
          onPress={openDrawer}
          accessibilityRole="button"
          accessibilityLabel="Open drawer"
          className="w-11 h-11 rounded-full items-center justify-center mt-1"
        >
          <Icon icon={PanelLeft} className="w-5 h-5 text-foreground" />
        </TouchableGlass>

        <View className="flex-1 items-center" pointerEvents="box-none">
          <AgentIdentity agentId={agentId} />
        </View>

        <View className="mt-1">
          <AgentScreenButton agentId={agentId} />
        </View>
      </View>
    </View>
  );
}
