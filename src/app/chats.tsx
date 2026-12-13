import { useDrawer } from "@/components/drawer-content";
import { Icon } from "@/components/icon";
import { Image } from "@/components/tw";
import { useAgents } from "@/lib/agents-store";
import { useConversations } from "@/lib/conversations-store";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Color, Link, Stack, useRouter } from "expo-router";
import { ChevronRight, Menu, Search } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";

type Filter = "all" | "starred";

function formatTimeAgo(timestamp: number): string {
  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  const weeks = Math.round(days / 7);
  return `${weeks} week${weeks === 1 ? "" : "s"} ago`;
}

type Chat = ReturnType<typeof useConversations>["conversations"][number];

function ChatRow({
  item,
  onRename,
  onDelete,
  onStar,
  onSelect,
}: {
  item: Chat;
  onRename: () => void;
  onDelete: () => void;
  onStar: () => void;
  onSelect: () => void;
}) {
  return (
    <Link href="/" asChild>
      <Link.Trigger>
        <Pressable
          onPress={onSelect}
          className="flex-row items-center px-5 py-4 active:bg-card"
        >
          <View className="flex-1 gap-0.5 mr-3">
            <Text
              numberOfLines={1}
              className="text-[17px] font-semibold tracking-[-0.15px] text-foreground"
              selectable
            >
              {item.title}
            </Text>
            <Text className="text-[13px] font-medium text-muted-foreground">
              {formatTimeAgo(item.updatedAt)}
            </Text>
          </View>
          {process.env.EXPO_OS === "ios" ? (
            <Image
              source="sf:chevron.right"
              className="w-2.5 h-4 font-medium text-muted-foreground"
            />
          ) : (
            <Icon
              icon={ChevronRight}
              className="w-2.5 h-4 text-muted-foreground"
            />
          )}
        </Pressable>
      </Link.Trigger>

      <Link.Menu>
        <Link.MenuAction
          title={item.starred ? "Unstar" : "Star"}
          icon={item.starred ? "star.fill" : "star"}
          onPress={onStar}
        />
        <Link.MenuAction title="Rename" icon="pencil" onPress={onRename} />
        <Link.MenuAction
          title="Delete"
          icon="trash"
          destructive
          onPress={onDelete}
        />
      </Link.Menu>
    </Link>
  );
}

function EmptySearch({ query }: { query: string }) {
  return (
    <View className="flex-1 items-center justify-center pt-32 gap-2">
      <Icon icon={Search} className="w-10 h-10 text-muted-foreground" />
      <Text className="text-[17px] font-medium text-muted-foreground text-center px-10">
        No results found for &ldquo;{query}&rdquo;
      </Text>
    </View>
  );
}

export default function ChatsScreen() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const {
    conversations,
    selectConversation,
    renameConversation,
    toggleStar,
    removeConversation,
  } = useConversations();
  const { selectAgentConversation } = useAgents();

  const filtered = useMemo(() => {
    let results = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    if (filter === "starred") {
      results = results.filter((conversation) => conversation.starred);
    }
    if (search) {
      const query = search.toLowerCase();
      results = results.filter((conversation) =>
        conversation.title.toLowerCase().includes(query),
      );
    }
    return results;
  }, [conversations, filter, search]);

  const handleRename = useCallback(
    (chat: Chat) => {
      if (process.env.EXPO_OS !== "ios") return;
      Alert.prompt(
        "Rename Chat",
        undefined,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "OK",
            onPress: (newTitle?: string) => {
              if (newTitle?.trim()) {
                renameConversation(chat.id, newTitle.trim());
              }
            },
          },
        ],
        "plain-text",
        chat.title,
      );
    },
    [renameConversation],
  );

  const handleDelete = useCallback(
    (chat: Chat) => {
      Alert.alert("Delete Chat", `Delete "${chat.title}"?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void removeConversation(chat.id).catch((caught: unknown) =>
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
    },
    [removeConversation],
  );

  const handleStar = useCallback(
    (chat: Chat) => toggleStar(chat.id),
    [toggleStar],
  );

  return (
    <>
      <Animated.FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        itemLayoutAnimation={LinearTransition.springify()
          .damping(28)
          .stiffness(320)}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustContentInsets
        automaticallyAdjustsScrollIndicatorInsets
        automaticallyAdjustKeyboardInsets
        contentContainerClassName="android:pb-safe pb-0"
        renderItem={({ item }) => (
          <ChatRow
            item={item}
            onRename={() => handleRename(item)}
            onDelete={() => handleDelete(item)}
            onStar={() => handleStar(item)}
            onSelect={() => {
              if (item.agentId == null) {
                selectConversation(item.id);
              } else {
                selectAgentConversation(item.agentId, item.id);
              }
            }}
          />
        )}
        ListEmptyComponent={search ? <EmptySearch query={search} /> : undefined}
      />

      <Stack.SearchBar
        placeholder="Search"
        hideWhenScrolling={false}
        onChangeText={(e) => setSearch(e.nativeEvent.text)}
        onCancelButtonPress={() => setSearch("")}
      />

      <LeftToolbar />
      <RightToolbar filter={filter} setFilter={setFilter} />
      <BottomToolbar />
    </>
  );
}

function LeftToolbar() {
  const { openDrawer } = useDrawer();

  if (process.env.EXPO_OS === "android") {
    return (
      <Stack.Toolbar placement="left" asChild>
        <Pressable
          onPress={openDrawer}
          accessibilityLabel="Open drawer"
          accessibilityRole="button"
          className="p-2 -ml-1 active:opacity-60"
        >
          <Icon icon={Menu} className="w-6 h-6 text-foreground" />
        </Pressable>
      </Stack.Toolbar>
    );
  }
  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button icon="list.bullet" onPress={openDrawer} />
    </Stack.Toolbar>
  );
}

function RightToolbar({
  filter,
  setFilter,
}: {
  filter: Filter;
  setFilter: (filter: Filter) => void;
}) {
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu icon="line.horizontal.3.decrease">
        <Stack.Toolbar.Menu inline>
          <Stack.Toolbar.MenuAction
            icon="bubble.left.and.bubble.right"
            isOn={filter === "all"}
            onPress={() => setFilter("all")}
          >
            All chats
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="star"
            isOn={filter === "starred"}
            onPress={() => setFilter("starred")}
          >
            Starred
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
}

function BottomToolbar() {
  const router = useRouter();

  return (
    <Stack.Toolbar placement="bottom">
      {isLiquidGlassAvailable() && (
        <Stack.Toolbar.SearchBarSlot separateBackground />
      )}
      <Stack.Toolbar.Button
        tintColor={Color.ios.label}
        icon="square.and.pencil"
        onPress={() => router.navigate("/")}
        separateBackground
      />
    </Stack.Toolbar>
  );
}
