import { AndroidGrabber } from "@/components/grabber";
import { Icon } from "@/components/icon";
import { useModel } from "@/components/model-context";
import { useConversations } from "@/lib/conversations-store";
import { cn } from "@/utils/tailwind";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import { Archive, Pencil, Sparkles, Star, Trash2 } from "lucide-react-native";
import { Alert, Pressable, Switch, Text, View } from "react-native";

function ActionRow({
  icon,
  label,
  destructive,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  destructive?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center px-5 py-3.5 gap-3.5 active:bg-muted"
    >
      <Icon
        icon={icon}
        className={cn(
          "w-5 h-5",
          destructive ? "text-red-500" : "text-foreground",
        )}
      />
      <Text
        className={cn(
          "flex-1 text-[17px] font-medium",
          destructive ? "text-red-500" : "text-foreground",
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export default function ModelPickerSheet() {
  const router = useRouter();
  const { extendedThinking, setExtendedThinking } = useModel();
  const {
    conversations,
    activeId,
    toggleStar,
    renameConversation,
    removeConversation,
  } = useConversations();

  const activeConversation = conversations.find((c) => c.id === activeId);

  const handleStar = () => {
    if (!activeConversation) return;
    Haptics.selectionAsync();
    toggleStar(activeConversation.id);
    router.back();
  };

  const handleRename = () => {
    if (!activeConversation || process.env.EXPO_OS !== "ios") return;
    Alert.prompt(
      "Rename Chat",
      undefined,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "OK",
          onPress: (newTitle?: string) => {
            if (newTitle?.trim()) {
              renameConversation(activeConversation.id, newTitle.trim());
              router.back();
            }
          },
        },
      ],
      "plain-text",
      activeConversation.title,
    );
  };

  const handleDelete = () => {
    if (!activeConversation) return;
    Alert.alert("Delete Chat", `Delete "${activeConversation.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void removeConversation(activeConversation.id)
            .then(() => router.back())
            .catch((caught: unknown) =>
              Alert.alert(
                "Could not delete conversation",
                caught instanceof Error
                  ? caught.message
                  : "The conversation could not be deleted.",
              ),
            );
        },
      },
    ]);
  };

  return (
    <View className="flex-1">
      {/* A plain view, not a scroll view, so the sheet can size itself to the content and nothing
          needs to scroll. */}
      <View>
        <AndroidGrabber />
        <Text className="text-center text-[17px] font-semibold text-foreground pt-6 pb-2">
          Model
        </Text>

        <View className="px-4 pt-2 pb-4">
          <View className="bg-card rounded-[12px] overflow-hidden border-continuous">
            <ActionRow icon={Archive} label="Add to project" onPress={() => router.back()} />
            <View className="h-px bg-border/60 ml-14" />
            <ActionRow
              icon={Star}
              label={activeConversation?.starred ? "Unstar" : "Star"}
              onPress={handleStar}
            />
            <View className="h-px bg-border/60 ml-14" />
            <ActionRow icon={Pencil} label="Rename" onPress={handleRename} />
            <View className="h-px bg-border/60 ml-14" />
            <ActionRow
              icon={Trash2}
              label="Delete"
              destructive
              onPress={handleDelete}
            />
          </View>

          <View className="bg-card rounded-[12px] overflow-hidden border-continuous mt-3">
            <View className="flex-row items-center px-5 py-3 gap-3.5">
              <Icon icon={Sparkles} className="w-5 h-5 text-foreground" />
              <View className="flex-1">
                <Text className="text-[17px] font-medium text-foreground">
                  Extended thinking
                </Text>
                <Text className="text-[13px] font-medium text-muted-foreground">
                  Think longer for complex tasks
                </Text>
              </View>
              <Switch
                value={extendedThinking}
                onValueChange={setExtendedThinking}
              />
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}
