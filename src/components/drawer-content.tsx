import "@/global.css";

import { getAgentDisplayName } from "@/components/agent";
import { AgentAvatar } from "@/components/agent-avatar";
import { Icon } from "@/components/icon";
import { TouchableGlass } from "@/components/touchable-glass";
import { SafeAreaView } from "@/components/tw";
import {
  useConversations,
  type LocalConversation,
} from "@/lib/conversations-store";
import { useAgents, type ManagedAgent } from "@/lib/agents-store";
import { useRunningPcIds } from "@/lib/use-running-pcs";
import { cn } from "@/utils/tailwind";
import type { Href } from "expo-router";
import {
  ChevronRight,
  Edit3,
  MoreHorizontal,
  Pin,
  Plus,
  Trash2,
} from "lucide-react-native";

import React, {
  createContext,
  use,
  useCallback,
  useEffect,
  useState,
} from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

type DrawerContextValue = {
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
};

const DrawerContext = createContext<DrawerContextValue | null>(null);

export function DrawerProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  const openDrawer = useCallback(() => setIsOpen(true), []);
  const closeDrawer = useCallback(() => setIsOpen(false), []);

  return (
    <DrawerContext value={{ isOpen, openDrawer, closeDrawer }}>
      {children}
    </DrawerContext>
  );
}

export function useDrawer() {
  const context = use(DrawerContext);
  if (!context) {
    throw new Error("useDrawer must be used within a DrawerProvider");
  }
  return context;
}

function DrawerAgentItem({
  agent,
  active,
  live,
  onPress,
}: {
  agent: ManagedAgent;
  active: boolean;
  live: boolean;
  onPress: () => void;
}) {
  const agentName = getAgentDisplayName(agent);
  const highlightOpacity = useSharedValue(active ? 1 : 0);
  const pressedOpacity = useSharedValue(0);
  const highlightStyle = useAnimatedStyle(() => ({
    opacity: highlightOpacity.get(),
  }));
  const pressedStyle = useAnimatedStyle(() => ({
    opacity: pressedOpacity.get(),
  }));

  useEffect(() => {
    highlightOpacity.set(
      withTiming(active ? 1 : 0, {
        duration: 160,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [active, highlightOpacity]);

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        pressedOpacity.set(withTiming(1, { duration: 80 }));
      }}
      onPressOut={() => {
        pressedOpacity.set(withTiming(0, { duration: 140 }));
      }}
      accessibilityRole="button"
      accessibilityLabel={`${agentName} agent${live ? ", Agent PC running" : ""}`}
      className="relative flex-row items-center gap-3 px-3 py-2.5 mx-2 rounded-3xl"
    >
      <Animated.View
        pointerEvents="none"
        className="absolute inset-0 rounded-3xl bg-accent"
        style={highlightStyle}
      />
      <Animated.View
        pointerEvents="none"
        className="absolute inset-0 rounded-3xl bg-foreground/10"
        style={pressedStyle}
      />
      <AgentAvatar
        isMain={agent.is_main}
        body={agent.body}
        theme={agent.theme}
        size={36}
        accessibilityLabel={`${agentName} profile picture`}
      />
      <View className="flex-1">
        <Text className="text-[15px] font-semibold tracking-[-0.15px] text-foreground">
          {agentName}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {agent.is_main ? "Main agent" : agent.description || "Agent"}
        </Text>
      </View>
      {live ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(120)}
          className="w-2 h-2 rounded-full"
          style={{ backgroundColor: "#30D158" }}
          accessibilityLabel="Agent PC running"
        />
      ) : null}
      <Icon icon={ChevronRight} className="w-4 h-4 text-muted-foreground" />
    </Pressable>
  );
}

function DrawerChatItem({
  title,
  onPress,
  active,
  onMore,
}: {
  title: string;
  onPress: () => void;
  active?: boolean;
  onMore: () => void;
}) {
  return (
    <View className="mx-2 mb-1">
      <View className={cn("flex-row items-center rounded-full", active && "bg-muted")}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          className="min-w-0 flex-1 rounded-full px-4 py-2.5 active:bg-accent"
        >
          <Animated.Text
            key={title}
            numberOfLines={1}
            entering={FadeIn.duration(150)}
            exiting={FadeOut.duration(100)}
            className={cn(
              "text-[15px] tracking-[-0.15px]",
              active ? "font-semibold text-foreground" : "font-medium text-muted-foreground",
            )}
          >
            {title}
          </Animated.Text>
        </Pressable>
        <Pressable
          onPress={onMore}
          accessibilityRole="button"
          accessibilityLabel={`Actions for ${title}`}
          className="h-9 w-9 items-center justify-center rounded-full active:bg-accent"
        >
          <Icon icon={MoreHorizontal} className="h-4 w-4 text-muted-foreground" />
        </Pressable>
      </View>
    </View>
  );
}

function ConversationQuickActions({
  conversation,
  onClose,
  onRename,
  onToggleStar,
  onDelete,
}: {
  conversation: LocalConversation | null;
  onClose: () => void;
  onRename: (id: number, title: string) => void;
  onToggleStar: (id: number) => void;
  onDelete: (conversation: LocalConversation) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState("");

  const saveRename = () => {
    const nextTitle = title.trim();
    if (!conversation || !nextTitle) return;
    onRename(conversation.id, nextTitle);
    onClose();
  };

  return (
    <Modal
      visible={conversation != null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end">
        <Pressable
          onPress={onClose}
          accessibilityLabel="Close conversation actions"
          className="absolute inset-0 bg-black/40"
        />
        <View className="gap-2 rounded-t-3xl bg-card px-4 pb-8 pt-3">
          <View className="mb-2 h-1 w-9 self-center rounded-full bg-muted-foreground/40" />
          <Text className="px-2 pb-1 text-base font-semibold text-foreground">
            {renaming ? "Rename conversation" : conversation?.title}
          </Text>
          {renaming ? (
            <>
              <TextInput
                autoFocus
                value={title}
                onChangeText={setTitle}
                onSubmitEditing={saveRename}
                returnKeyType="done"
                accessibilityLabel="Conversation name"
                className="rounded-2xl bg-muted px-4 py-3 text-foreground"
              />
              <View className="mt-1 flex-row gap-2">
                <Pressable
                  onPress={() => setRenaming(false)}
                  className="h-11 flex-1 items-center justify-center rounded-full bg-muted active:bg-accent"
                >
                  <Text className="font-semibold text-foreground">Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={saveRename}
                  disabled={!title.trim()}
                  className="h-11 flex-1 items-center justify-center rounded-full bg-foreground active:opacity-80"
                >
                  <Text className="font-semibold text-background">Save</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Pressable
                onPress={() => setRenaming(true)}
                className="flex-row items-center gap-3 rounded-xl px-3 py-3 active:bg-muted"
              >
                <Icon icon={Edit3} className="h-4 w-4 text-foreground" />
                <Text className="text-[15px] text-foreground">Rename</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (conversation) onToggleStar(conversation.id);
                  onClose();
                }}
                className="flex-row items-center gap-3 rounded-xl px-3 py-3 active:bg-muted"
              >
                <Icon icon={Pin} className="h-4 w-4 text-foreground" />
                <Text className="text-[15px] text-foreground">
                  {conversation?.starred ? "Unstar" : "Star"}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (conversation) onDelete(conversation);
                }}
                className="flex-row items-center gap-3 rounded-xl px-3 py-3 active:bg-red-500/10"
              >
                <Icon icon={Trash2} className="h-4 w-4 text-red-500" />
                <Text className="text-[15px] text-red-500">Delete</Text>
              </Pressable>
              <Pressable
                onPress={onClose}
                className="mt-1 h-11 items-center justify-center rounded-full bg-muted active:bg-accent"
              >
                <Text className="font-semibold text-foreground">Cancel</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

export function DrawerContent({
  onNavigate,
}: {
  onNavigate: (path: Href) => void;
}) {
  const { isOpen } = useDrawer();
  const {
    conversations,
    activeId,
    clearAllConversations,
    selectOrCreateEmptyConversation,
    renameConversation,
    toggleStar,
    removeConversation,
  } = useConversations();
  const [quickActionConversation, setQuickActionConversation] =
    useState<LocalConversation | null>(null);
  const [isClearingAll, setIsClearingAll] = useState(false);
  const {
    agents,
    activeAgentId,
    ready: agentsReady,
    loading: agentsLoading,
    error: agentsError,
    refreshAgents,
    selectAgent,
    selectAgentConversation,
  } = useAgents();
  const { runningIds: liveAgentIds } = useRunningPcIds(
    agents.map((agent) => agent.id),
    isOpen,
  );
  const sidebarAgents = [...agents].sort(
    (a, b) => Number(b.is_main) - Number(a.is_main),
  );
  const activeAgent = agents.find((agent) => agent.id === activeAgentId);
  const activeAgentConversations = conversations
    .filter((conversation) => conversation.agentId === activeAgentId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const confirmClearAllConversations = useCallback(() => {
    Alert.alert(
      "Delete all conversations?",
      "This removes conversations for every agent and creates a new empty chat for each agent.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete all",
          style: "destructive",
          onPress: () => {
            setQuickActionConversation(null);
            setIsClearingAll(true);
            void clearAllConversations(
              agents.map((agent) => agent.id),
              activeAgentId ?? undefined,
            )
              .then(() => onNavigate("/"))
              .catch((caught: unknown) =>
                Alert.alert(
                  "Could not delete conversations",
                  caught instanceof Error
                    ? caught.message
                    : "The conversations could not be deleted.",
                ),
              )
              .finally(() => setIsClearingAll(false));
          },
        },
      ],
    );
  }, [activeAgentId, agents, clearAllConversations, onNavigate]);
  const deleteFromQuickActions = useCallback(
    (conversation: LocalConversation) => {
      setQuickActionConversation(null);
      Alert.alert("Delete conversation", `Delete "${conversation.title}"?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void removeConversation(conversation.id).catch(
              (caught: unknown) =>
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

  return (
    <SafeAreaView
      // NOTE: Some issue with uniwind that prevents updates for this component.
      className="flex-1"
      edges={["top", "bottom", "left"]}
    >
      {/* Header */}
      <View className="px-4 pt-2 pb-3">
        <Text className="text-[28px] font-bold text-foreground">
          Chats
        </Text>
      </View>

      {/* Agent navigation and conversation history */}
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 8 }}
      >
        <View className="flex-row items-center justify-between px-6 pt-2 pb-2">
          <Text className="text-[13px] font-semibold text-muted-foreground">
            Agents
          </Text>
        </View>
        {agentsLoading && agents.length === 0 ? (
          <Text className="px-6 py-2 text-sm text-muted-foreground">
            Loading agents...
          </Text>
        ) : null}
        {agentsError ? (
          <View className="px-6 py-2">
            <Text className="text-sm text-red-500">
              Could not load agents: {agentsError.message}
            </Text>
            <Pressable
              onPress={() => {
                void refreshAgents().catch((caught) =>
                  console.error("Failed to load Vortex agents", caught),
                );
              }}
              className="mt-1 self-start rounded-full px-2 py-1 active:bg-muted"
            >
              <Text className="text-sm font-semibold text-red-500">Retry</Text>
            </Pressable>
          </View>
        ) : null}
        <View className="gap-1">
          {sidebarAgents.map((agent) => (
            <DrawerAgentItem
              key={agent.id}
              agent={agent}
              active={agent.id === activeAgentId}
              live={liveAgentIds.includes(agent.id)}
              onPress={() => selectAgent(agent.id)}
            />
          ))}
        </View>
        {activeAgent ? (
          <Animated.View
            key={activeAgent.id}
            entering={FadeIn.duration(180)}
            className="mt-2"
          >
            <View className="px-6 pb-2">
              <Text className="text-[12px] font-semibold text-muted-foreground">
                {getAgentDisplayName(activeAgent)} conversations
              </Text>
            </View>
            {activeAgentConversations.length === 0 ? (
              <Text className="px-6 py-2 text-sm text-muted-foreground">
                No conversations
              </Text>
            ) : null}
            {activeAgentConversations.map((conversation) => (
              <DrawerChatItem
                key={conversation.id}
                title={conversation.title}
                active={conversation.id === activeId}
                onMore={() => setQuickActionConversation(conversation)}
                onPress={() => {
                  selectAgentConversation(activeAgent.id, conversation.id);
                  onNavigate("/");
                }}
              />
            ))}
          </Animated.View>
        ) : null}
        <ConversationQuickActions
          key={quickActionConversation?.id ?? "closed"}
          conversation={quickActionConversation}
          onClose={() => setQuickActionConversation(null)}
          onRename={renameConversation}
          onToggleStar={toggleStar}
          onDelete={deleteFromQuickActions}
        />
        {!agentsLoading && agents.length === 0 && !agentsError ? (
          <Text className="px-6 py-2 text-sm text-muted-foreground">
            No agents available.
          </Text>
        ) : null}
      </ScrollView>

      {/* Footer */}
      <View className="flex-row items-center px-4 py-3">
        <TouchableGlass
          onPress={() => onNavigate("/(settings)/settings")}
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          className="rounded-full p-2 flex-row items-center gap-2.5"
        >
          <View className="w-8 h-8 rounded-full bg-user-bubble items-center justify-center">
            <Text className="text-[13px] font-semibold text-black">
              EB
            </Text>
          </View>
          <Text className="text-sm font-semibold tracking-[-0.15px] text-foreground">
            Evan Bacon
          </Text>
        </TouchableGlass>
        <View className="flex-1" />
        <View className="flex-row items-center gap-2">
          <TouchableGlass
            onPress={confirmClearAllConversations}
            disabled={!agentsReady || agentsLoading || isClearingAll}
            accessibilityRole="button"
            accessibilityLabel="Delete all conversations"
            className="w-10 h-10 rounded-full active:bg-red-500/10 items-center justify-center"
          >
            <Icon icon={Trash2} className="w-5 h-5 text-red-500" />
          </TouchableGlass>
          <TouchableGlass
            onPress={() => {
              selectOrCreateEmptyConversation(activeAgentId ?? undefined);
              onNavigate("/");
            }}
            disabled={activeAgentId == null}
            accessibilityRole="button"
            accessibilityLabel="New chat"
            className="w-10 h-10 rounded-full bg-foreground active:bg-muted items-center justify-center"
          >
            <Icon
              icon={Plus}
              className="w-6 h-6 text-background"
            />
          </TouchableGlass>
        </View>
      </View>
    </SafeAreaView>
  );
}
