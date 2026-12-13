import { Icon } from "@/components/icon";
import { Image } from "@/components/tw";
import type { AgentTheme } from "@/lib/agent-theme";
import type { AgentBodyVariant } from "@/lib/agent-body";
import { Bot } from "lucide-react-native";
import { View } from "react-native";
import { AGENT_IMAGE, BOT_STAR_IMAGE } from "./agent";

export function AgentAvatar({
  isMain,
  body,
  theme,
  size,
  accessibilityLabel,
}: {
  isMain: boolean;
  body: AgentBodyVariant;
  theme: AgentTheme;
  size: number;
  accessibilityLabel: string;
}) {
  const image = isMain ? AGENT_IMAGE : body === "star" ? BOT_STAR_IMAGE : null;

  if (image) {
    return (
      <Image
        source={image}
        contentFit="contain"
        transition={120}
        cachePolicy="memory-disk"
        accessibilityLabel={accessibilityLabel}
        style={{
          width: size,
          height: size,
          borderRadius: isMain ? size / 2 : 0,
          zIndex: 2,
          position: "relative",
        }}
      />
    );
  }

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.color,
        zIndex: 2,
        position: "relative",
      }}
    >
      <Icon
        icon={Bot}
        style={{
          width: size * 0.5,
          height: size * 0.5,
          color: theme.foregroundColor,
        }}
      />
    </View>
  );
}
