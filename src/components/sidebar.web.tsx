import { getAgentDisplayName } from "@/components/agent";
import { AgentAvatar } from "@/components/agent-avatar";
import { useAgents, type ManagedAgent } from "@/lib/agents-store";
import { useConversations } from "@/lib/conversations-store";
import { useRunningPcIds } from "@/lib/use-running-pcs";
import { TouchableGlass } from "@/components/touchable-glass";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Link, useRouter } from "expo-router";
import {
  ChevronRight,
  Edit3,
  LogOut,
  MessageSquarePlus,
  MoreHorizontal,
  PanelLeft,
  PanelLeftOpen,
  Pin,
  SquarePen,
  Trash2,
  User,
} from "lucide-react";
import { type ReactNode, useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

const MENU_CONTENT_CLASS =
  "z-[100] min-w-[180px] rounded-xl bg-card p-1.5 shadow-float border border-border/40 animate-fade-up";

const MENU_ITEM_CLASS =
  "flex cursor-default select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-foreground outline-none data-[highlighted]:bg-accent";

const MENU_SEPARATOR_CLASS = "my-1 h-px bg-border/40";

const MENU_DESTRUCTIVE_CLASS =
  "flex cursor-default select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-red-500 outline-none data-[highlighted]:bg-red-500/10";

function SidebarTooltip({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="right"
          sideOffset={8}
          className="z-[100] rounded-lg bg-foreground px-3 py-1.5 text-[13px] text-background shadow-float animate-fade-up"
        >
          {label}
          <Tooltip.Arrow className="fill-foreground" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function WebAgentRow({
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

  return (
    <Pressable
      onPress={onPress}
      className={`mx-2 flex-row items-center gap-3 rounded-3xl px-3 py-2.5 transition-colors duration-200 ease-out ${
        active
          ? "bg-accent active:bg-foreground/10"
          : "hover:bg-accent/50 active:bg-foreground/10"
      }`}
      accessibilityLabel={`${agentName} agent${live ? ", Agent PC running" : ""}`}
      accessibilityRole="button"
    >
      <AgentAvatar
        isMain={agent.is_main}
        body={agent.body}
        theme={agent.theme}
        size={36}
        accessibilityLabel={`${agentName} profile picture`}
      />
      <View className="flex-1">
        <Text className="text-[14px] font-semibold text-foreground">
          {agentName}
        </Text>
        <Text numberOfLines={1} className="text-[11px] text-muted-foreground">
          {agent.is_main ? "Main agent" : agent.description || "Agent"}
        </Text>
      </View>
      {live ? (
        <View className="h-2 w-2 rounded-full bg-[#30D158]" />
      ) : null}
      <ChevronRight
        size={15}
        strokeWidth={1.8}
        className="text-muted-foreground"
      />
    </Pressable>
  );
}

/**
 * Sidebar matching the native drawer content layout:
 * - Bold "Chats" title
 * - Agent navigation with conversations grouped under the selected agent
 * - Scrollable conversation history
 * - Footer with user avatar + new chat button
 *
 * Collapses on desktop, slides on mobile.
 */
export function Sidebar({
  isOpen,
  onToggle,
  isCollapsed,
  onCollapse,
}: {
  isOpen: boolean;
  onToggle: () => void;
  isCollapsed: boolean;
  onCollapse: () => void;
}) {
  const router = useRouter();
  const [isClearingAll, setIsClearingAll] = useState(false);
  const {
    conversations,
    activeId,
    clearAllConversations,
    selectOrCreateEmptyConversation,
    toggleStar,
    renameConversation,
    removeConversation,
  } = useConversations();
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
  const sidebarAgents = [...agents].sort(
    (a, b) => Number(b.is_main) - Number(a.is_main),
  );
  const activeAgent = agents.find((agent) => agent.id === activeAgentId);
  const { runningIds: runningPcIds } = useRunningPcIds(
    agents.map((agent) => agent.id),
    !isCollapsed,
  );
  const activeAgentConversations = conversations
    .filter((conversation) => conversation.agentId === activeAgentId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const promptRename = useCallback(
    (chat: (typeof conversations)[number]) => {
      const title = window.prompt("Rename conversation", chat.title);
      if (title?.trim()) renameConversation(chat.id, title.trim());
    },
    [renameConversation],
  );
  const confirmClearAllConversations = useCallback(() => {
    if (
      !window.confirm(
        "Delete conversations for every agent and create a new empty chat for each agent?",
      )
    ) {
      return;
    }
    setIsClearingAll(true);
    void clearAllConversations(
      agents.map((agent) => agent.id),
      activeAgentId ?? undefined,
    )
      .then(() => router.replace("/"))
      .catch((caught: unknown) =>
        window.alert(
          caught instanceof Error
            ? caught.message
            : "The conversations could not be deleted.",
        ),
      )
      .finally(() => setIsClearingAll(false));
  }, [activeAgentId, agents, clearAllConversations, router]);

  return (
    <>
      {/* Mobile overlay */}
      <Pressable
        onPress={onToggle}
        aria-hidden={!isOpen}
        className={`fixed inset-0 z-40 bg-black/30 md:hidden ${
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        // @ts-expect-error: Web-only CSS transition property
        style={{ transition: "opacity 0.3s cubic-bezier(0.32, 0.72, 0, 1)" }}
      />

      {/* Sidebar */}
      <View
        className={`
          fixed left-0 top-0 z-50 flex h-dvh flex-col bg-sidebar
          md:relative md:z-auto
          ${isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}
        style={{
          width: isCollapsed ? 48 : 280,
          overflow: "hidden",
          // @ts-expect-error: Web-only CSS transition property
          transition:
            "width 0.3s cubic-bezier(0.32, 0.72, 0, 1), translate 0.3s cubic-bezier(0.32, 0.72, 0, 1), transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)",
        }}
      >
        {/* Header */}
        {!isCollapsed && (
          <View className="flex flex-row items-center px-4 pt-5 pb-3">
            <View className="flex flex-row items-center justify-between flex-1">
              <Text className="text-[28px] font-bold text-foreground">
                Chats
              </Text>
              <View className="flex flex-row items-center gap-1">
                {/* Close button on mobile */}
                <Pressable
                  onPress={onToggle}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent md:hidden"
                >
                  <Text className="text-sm">✕</Text>
                </Pressable>
                {/* Collapse button on desktop */}
                <Pressable
                  onPress={onCollapse}
                  className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <PanelLeft size={18} strokeWidth={1.5} />
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {/* Agent navigation and conversation history */}
        {!isCollapsed && (
          <ScrollView
            className="flex-1"
            nativeID="chat-sidebar-scroll"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 8 }}
          >
            <View className="flex-row items-center justify-between px-6 pt-2 pb-2">
              <Text className="text-[12px] font-semibold text-muted-foreground/60 uppercase tracking-wider">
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
                  className="mt-1 self-start rounded-full px-2 py-1 active:bg-accent"
                >
                  <Text className="text-sm font-semibold text-red-500">
                    Retry
                  </Text>
                </Pressable>
              </View>
            ) : null}
            <View className="gap-1">
              {sidebarAgents.map((agent) => (
                <WebAgentRow
                  key={agent.id}
                  agent={agent}
                  active={agent.id === activeAgentId}
                  live={runningPcIds.includes(agent.id)}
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
                  <Text className="text-[12px] font-semibold text-muted-foreground/60 uppercase tracking-wider">
                    {getAgentDisplayName(activeAgent)} conversations
                  </Text>
                </View>
                {activeAgentConversations.length === 0 ? (
                  <Text className="px-6 py-1 text-[13px] text-muted-foreground">
                    No conversations
                  </Text>
                ) : null}
                {activeAgentConversations.map((chat) => {
                  const isActive = chat.id === activeId;
                  return (
                    <View key={chat.id} className="mx-2 mb-1">
                      <View
                        className={`flex-row items-center rounded-full ${
                          isActive ? "bg-accent" : ""
                        }`}
                      >
                        <Link href="/" asChild>
                          <Pressable
                            onPress={() =>
                              selectAgentConversation(activeAgent.id, chat.id)
                            }
                            className={`min-w-0 flex-1 rounded-full px-4 py-2.5 ${
                              isActive
                                ? ""
                                : "hover:bg-accent/50 active:bg-accent"
                            }`}
                          >
                            <Animated.Text
                              key={chat.title}
                              numberOfLines={1}
                              entering={FadeIn.duration(150)}
                              exiting={FadeOut.duration(100)}
                              className={`text-[15px] ${
                                isActive
                                  ? "text-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {chat.title}
                            </Animated.Text>
                          </Pressable>
                        </Link>
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger asChild>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Actions for ${chat.title}`}
                              className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent active:bg-accent"
                            >
                              <MoreHorizontal size={16} />
                            </Pressable>
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Portal>
                            <DropdownMenu.Content
                              side="right"
                              align="start"
                              className={MENU_CONTENT_CLASS}
                            >
                              <DropdownMenu.Item
                                onSelect={() => toggleStar(chat.id)}
                                className={MENU_ITEM_CLASS}
                              >
                                <Pin size={14} strokeWidth={1.5} />
                                {chat.starred ? "Unstar" : "Star"}
                              </DropdownMenu.Item>
                              <DropdownMenu.Item
                                onSelect={() => promptRename(chat)}
                                className={MENU_ITEM_CLASS}
                              >
                                <Edit3 size={14} strokeWidth={1.5} />
                                Rename
                              </DropdownMenu.Item>
                              <DropdownMenu.Separator
                                className={MENU_SEPARATOR_CLASS}
                              />
                              <DropdownMenu.Item
                                onSelect={() => {
                                  void removeConversation(chat.id).catch(
                                    (caught: unknown) =>
                                      window.alert(
                                        caught instanceof Error
                                          ? caught.message
                                          : "The conversation could not be deleted.",
                                      ),
                                  );
                                }}
                                className={MENU_DESTRUCTIVE_CLASS}
                              >
                                <Trash2 size={14} strokeWidth={1.5} />
                                Delete
                              </DropdownMenu.Item>
                            </DropdownMenu.Content>
                          </DropdownMenu.Portal>
                        </DropdownMenu.Root>
                      </View>
                    </View>
                  );
                })}
              </Animated.View>
            ) : null}
            {!agentsLoading && agents.length === 0 && !agentsError ? (
              <Text className="px-6 py-2 text-sm text-muted-foreground">
                No agents available.
              </Text>
            ) : null}
          </ScrollView>
        )}

        {/* Collapsed icon rail */}
        {isCollapsed && (
          <Tooltip.Provider delayDuration={200}>
            <View className="flex flex-col items-center gap-1 pt-3 px-1.5">
              <SidebarTooltip label="Open sidebar">
                <Pressable
                  onPress={onCollapse}
                  className="sidebar-toggle-btn flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <View className="sidebar-toggle-default">
                    <PanelLeft size={18} strokeWidth={1.5} />
                  </View>
                  <View className="sidebar-toggle-hover">
                    <PanelLeftOpen size={18} strokeWidth={1.5} />
                  </View>
                </Pressable>
              </SidebarTooltip>
              {sidebarAgents.map((agent) => (
                <SidebarTooltip
                  key={agent.id}
                  label={getAgentDisplayName(agent)}
                >
                  <Pressable
                    onPress={() => selectAgent(agent.id)}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                      agent.id === activeAgentId
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground"
                    }`}
                    accessibilityLabel={`${getAgentDisplayName(agent)} agent`}
                    accessibilityRole="button"
                  >
                    <AgentAvatar
                      isMain={agent.is_main}
                      body={agent.body}
                      theme={agent.theme}
                      size={24}
                      accessibilityLabel={`${getAgentDisplayName(agent)} profile picture`}
                    />
                  </Pressable>
                </SidebarTooltip>
              ))}
              <SidebarTooltip label="New chat">
                <Link href="/" asChild>
                  <Pressable
                    onPress={() =>
                      selectOrCreateEmptyConversation(activeAgentId ?? undefined)
                    }
                    disabled={activeAgentId == null}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <SquarePen size={18} strokeWidth={1.5} />
                  </Pressable>
                </Link>
              </SidebarTooltip>
            </View>
          </Tooltip.Provider>
        )}

        {/* Spacer when collapsed */}
        {isCollapsed && <View className="flex-1" />}

        {/* Footer */}
        {!isCollapsed && (
          <View className="border-t border-border/40 px-3 py-3">
            <View className="flex flex-row items-center">
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <TouchableGlass className="flex flex-row items-center gap-2.5 rounded-full p-2 hover:opacity-70 active:opacity-60">
                    <View className="rounded-full bg-user-bubble items-center justify-center shrink-0 w-8 h-8">
                      <Text className="font-semibold text-black text-[13px]">
                        EB
                      </Text>
                    </View>
                    <Text className="text-sm text-foreground">Evan Bacon</Text>
                  </TouchableGlass>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    side="top"
                    sideOffset={8}
                    align="start"
                    className={MENU_CONTENT_CLASS}
                  >
                    <DropdownMenu.Item
                      className={MENU_ITEM_CLASS}
                      onSelect={() => router.navigate("/(settings)/settings")}
                    >
                      <User size={14} strokeWidth={1.5} />
                      Profile
                    </DropdownMenu.Item>
                    <DropdownMenu.Separator
                      className={MENU_SEPARATOR_CLASS}
                    />
                    <DropdownMenu.Item className={MENU_DESTRUCTIVE_CLASS}>
                      <LogOut size={14} strokeWidth={1.5} />
                      Sign out
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>

              <View className="flex-1" />
              <View className="flex-row items-center gap-2">
                <Pressable
                  onPress={confirmClearAllConversations}
                  disabled={!agentsReady || agentsLoading || isClearingAll}
                  accessibilityRole="button"
                  accessibilityLabel="Delete all conversations"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-red-500 hover:bg-red-500/10 active:bg-red-500/10"
                >
                  <Trash2 size={17} strokeWidth={1.7} />
                </Pressable>
                <Link href="/" asChild>
                  <Pressable
                    onPress={() =>
                      selectOrCreateEmptyConversation(activeAgentId ?? undefined)
                    }
                    disabled={activeAgentId == null}
                    className="w-10 h-10 rounded-full bg-foreground hover:bg-foreground/90 active:bg-foreground/80 items-center justify-center flex"
                  >
                    <View className="text-background">
                      <MessageSquarePlus size={18} strokeWidth={1.5} />
                    </View>
                  </Pressable>
                </Link>
              </View>
            </View>
          </View>
        )}
      </View>
    </>
  );
}

export function SidebarToggle({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      <PanelLeft size={18} strokeWidth={1.5} />
    </Pressable>
  );
}
