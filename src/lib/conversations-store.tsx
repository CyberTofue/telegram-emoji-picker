import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  clearConversation as clearConversationRequest,
  isTitleConversationId,
  VORTEX_CONFIGURED,
  VortexError,
} from "./vortex";
import { clearCachedMessages } from "./message-cache";

const CONVERSATIONS_KEY = "vortex.conversations.v1";
const ACTIVE_KEY = "vortex.activeConversation.v1";

export type LocalConversation = {
  id: number;
  agentId?: number;
  title: string;
  updatedAt: number;
  starred: boolean;
};

export type AgentConversationLink = {
  agentId: number;
  conversationIds: number[];
};

type ConversationsValue = {
  conversations: LocalConversation[];
  activeId: number | null;
  ready: boolean;
  createConversation: (agentId?: number) => number;
  clearAllConversations: (
    agentIds: number[],
    selectedAgentId?: number,
  ) => Promise<number>;
  removeAgentConversations: (
    agentId: number,
    remoteConversationIds: number[],
  ) => Promise<void>;
  selectOrCreateEmptyConversation: (agentId?: number) => number;
  syncAgentConversations: (
    links: AgentConversationLink[],
    agentIds: number[],
    mainAgentId: number | null,
  ) => void;
  selectConversation: (id: number) => void;
  renameConversation: (id: number, title: string) => void;
  setGeneratedTitle: (id: number, title: string) => void;
  toggleStar: (id: number) => void;
  removeConversation: (id: number) => Promise<void>;
  /** Records that a conversation was used, and names it if it is still untitled. */
  touchConversation: (id: number, firstMessage?: string) => void;
};

const ConversationsContext = createContext<ConversationsValue | null>(null);

/** Conversation ids are the client's own positive integers. */
function nextId(existing: LocalConversation[]) {
  const usedIds = new Set(existing.map((item) => item.id));
  const firstCandidate = Math.max(
    1,
    Math.floor(Date.now() / 1000) % 1_000_000,
  );
  for (let offset = 0; offset < 1_000_000; offset += 1) {
    const id = ((firstCandidate + offset - 1) % 1_000_000) + 1;
    if (!usedIds.has(id)) return id;
  }
  throw new Error("No available local conversation IDs remain.");
}

function nextUsageTimestamp(conversations: LocalConversation[]) {
  return conversations.reduce(
    (timestamp, conversation) =>
      Math.max(timestamp, conversation.updatedAt + 1),
    Date.now(),
  );
}

async function deleteRemoteConversations(ids: number[]) {
  if (!VORTEX_CONFIGURED) return;

  const uniqueIds = Array.from(new Set(ids));
  const results = await Promise.allSettled(
    uniqueIds.map(async (id) => {
      try {
        await clearConversationRequest(id);
      } catch (error) {
        if (error instanceof VortexError && error.status === 404) return;
        throw error;
      }
    }),
  );
  const failures = results.flatMap((result, index) =>
    result.status === "rejected"
      ? [`${uniqueIds[index]}: ${String(result.reason)}`]
      : [],
  );
  if (failures.length > 0) {
    throw new Error(
      `Could not delete ${failures.length} conversation(s) from the server: ${failures.slice(0, 3).join("; ")}`,
    );
  }
}

export function ConversationsProvider({ children }: { children: ReactNode }) {
  const [conversations, setConversations] = useState<LocalConversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const loadedRef = useRef(false);
  const conversationsRef = useRef<LocalConversation[]>([]);
  const activeIdRef = useRef<number | null>(null);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);
  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  // Restore the saved list, seeding one conversation on a fresh install.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [rawList, rawActive] = await Promise.all([
          AsyncStorage.getItem(CONVERSATIONS_KEY),
          AsyncStorage.getItem(ACTIVE_KEY),
        ]);
        if (cancelled) return;
        const parsed = rawList
          ? (JSON.parse(rawList) as LocalConversation[])
          : [];
        const seen = new Set<number>();
        const list = Array.isArray(parsed)
          ? parsed.filter((item) => {
              if (!Number.isInteger(item?.id) || seen.has(item.id)) return false;
              seen.add(item.id);
              return true;
            })
          : [];
        if (list.length === 0) {
          const created: LocalConversation = {
            id: nextId([]),
            title: "New chat",
            updatedAt: Date.now(),
            starred: false,
          };
          setConversations([created]);
          conversationsRef.current = [created];
          setActiveId(created.id);
          activeIdRef.current = created.id;
        } else {
          setConversations(list);
          conversationsRef.current = list;
          const active = Number(rawActive);
          const restoredActiveId = list.some((item) => item.id === active)
            ? active
            : list[0].id;
          setActiveId(restoredActiveId);
          activeIdRef.current = restoredActiveId;
        }
      } finally {
        if (!cancelled) {
          loadedRef.current = true;
          setReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist whenever the list settles.
  useEffect(() => {
    if (!loadedRef.current) return;
    void AsyncStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(conversations));
  }, [conversations]);

  useEffect(() => {
    if (!loadedRef.current || activeId == null) return;
    void AsyncStorage.setItem(ACTIVE_KEY, String(activeId));
  }, [activeId]);

  const createConversation = useCallback((agentId?: number) => {
    const created: LocalConversation = {
      id: nextId(conversationsRef.current),
      agentId,
      title: "New chat",
      updatedAt: nextUsageTimestamp(conversationsRef.current),
      starred: false,
    };
    const nextList = [created, ...conversationsRef.current];
    conversationsRef.current = nextList;
    setConversations(nextList);
    setActiveId(created.id);
    activeIdRef.current = created.id;
    return created.id;
  }, []);

  const clearAllConversations = useCallback(
    async (agentIds: number[], selectedAgentId?: number) => {
      const previous = conversationsRef.current;
      await deleteRemoteConversations(previous.map((conversation) => conversation.id));
      await Promise.all(
        previous.map((conversation) =>
          clearCachedMessages(conversation.id, conversation.agentId),
        ),
      );
      const targetAgentIds = Array.from(new Set(agentIds));
      const targets: (number | undefined)[] = targetAgentIds.length
        ? targetAgentIds
        : [undefined];
      let next: LocalConversation[] = [];

      for (const agentId of targets) {
        next = [
          {
            id: nextId([...previous, ...next]),
            agentId,
            title: "New chat",
            updatedAt: nextUsageTimestamp(next),
            starred: false,
          },
          ...next,
        ];
      }

      conversationsRef.current = next;
      setConversations(next);
      const selectedConversation =
        next.find((conversation) => conversation.agentId === selectedAgentId) ??
        next[0];
      if (!selectedConversation) {
        throw new Error("Failed to create empty conversations after clearing.");
      }
      setActiveId(selectedConversation.id);
      activeIdRef.current = selectedConversation.id;
      return selectedConversation.id;
    },
    [],
  );

  const removeAgentConversations = useCallback(
    async (agentId: number, remoteConversationIds: number[]) => {
      const ids = new Set([
        ...remoteConversationIds.filter(
          (id) => Number.isInteger(id) && id > 0,
        ),
        ...conversationsRef.current
          .filter((conversation) => conversation.agentId === agentId)
          .map((conversation) => conversation.id),
      ]);

      await deleteRemoteConversations([...ids]);
      await Promise.all(
        [...ids].map((id) => clearCachedMessages(id, agentId)),
      );
      const next = conversationsRef.current.filter(
        (conversation) => !ids.has(conversation.id),
      );
      conversationsRef.current = next;
      setConversations(next);

      if (activeIdRef.current != null && ids.has(activeIdRef.current)) {
        const fallbackId = conversationsRef.current[0]?.id ?? null;
        activeIdRef.current = fallbackId;
        setActiveId(fallbackId);
      }
    },
    [],
  );

  const touchConversation = useCallback((id: number, firstMessage?: string) => {
    setConversations((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        const shouldName =
          Boolean(firstMessage) &&
          (item.title === "New chat" || item.title === `Conversation ${id}`);
        return {
          ...item,
          title: shouldName
            ? firstMessage!.trim().slice(0, 60) || item.title
            : item.title,
          updatedAt: nextUsageTimestamp(current),
        };
      }),
    );
  }, []);

  const selectOrCreateEmptyConversation = useCallback(
    (agentId?: number) => {
      const emptyConversation = conversationsRef.current
        .filter(
          (conversation) =>
            conversation.title === "New chat" &&
            conversation.agentId === agentId,
        )
        .sort((a, b) => b.updatedAt - a.updatedAt)[0];

      if (emptyConversation) {
        touchConversation(emptyConversation.id);
        setActiveId(emptyConversation.id);
        activeIdRef.current = emptyConversation.id;
        return emptyConversation.id;
      }

      return createConversation(agentId);
    },
    [createConversation, touchConversation],
  );

  const syncAgentConversations = useCallback(
    (
      links: AgentConversationLink[],
      agentIds: number[],
      mainAgentId: number | null,
    ) => {
      const validAgentIds = new Set(agentIds);
      const agentByConversation = new Map<number, number>();
      for (const link of links) {
        for (const id of link.conversationIds) {
          if (Number.isInteger(id) && id > 0 && !isTitleConversationId(id)) {
            const existingAgentId = agentByConversation.get(id);
            if (
              existingAgentId != null &&
              existingAgentId !== link.agentId
            ) {
              throw new Error(
                `Conversation ${id} is linked to multiple agents (${existingAgentId} and ${link.agentId}).`,
              );
            }
            agentByConversation.set(id, link.agentId);
          }
        }
      }

      const current = conversationsRef.current.filter(
        (item) => !isTitleConversationId(item.id),
      );
      const knownIds = new Set(current.map((item) => item.id));
      const next = current.map((item) => {
        const remoteAgentId = agentByConversation.get(item.id);
        const agentId =
          remoteAgentId ??
          (item.agentId != null && validAgentIds.has(item.agentId)
            ? item.agentId
            : mainAgentId ?? undefined);
        return item.agentId === agentId ? item : { ...item, agentId };
      });

      for (const [id, agentId] of agentByConversation) {
        if (knownIds.has(id) || !validAgentIds.has(agentId)) continue;
        next.push({
          id,
          agentId,
          title: `Conversation ${id}`,
          updatedAt: Date.now(),
          starred: false,
        });
      }

      conversationsRef.current = next;
      setConversations(next);
    },
    [],
  );

  const selectConversation = useCallback((id: number) => {
    setActiveId(id);
    activeIdRef.current = id;
  }, []);

  const renameConversation = useCallback((id: number, title: string) => {
    setConversations((current) =>
      current.map((item) => (item.id === id ? { ...item, title } : item)),
    );
  }, []);

  const setGeneratedTitle = useCallback((id: number, title: string) => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;
    setConversations((current) =>
      current.map((item) => {
        const isUntitled =
          item.title === "New chat" || item.title === `Conversation ${id}`;
        return item.id === id && isUntitled
          ? { ...item, title: trimmedTitle }
          : item;
      }),
    );
  }, []);

  const toggleStar = useCallback((id: number) => {
    setConversations((current) =>
      current.map((item) =>
        item.id === id ? { ...item, starred: !item.starred } : item,
      ),
    );
  }, []);

  const removeConversation = useCallback(
    async (id: number) => {
      await deleteRemoteConversations([id]);
      const current = conversationsRef.current;
      if (!current.some((item) => item.id === id)) return;
      const removedConversation = current.find((item) => item.id === id);
      await clearCachedMessages(id, removedConversation?.agentId);
      const next = current.filter((item) => item.id !== id);
      conversationsRef.current = next;
      setConversations(next);

      if (activeIdRef.current === id) {
        const emptyConversation = next
          .filter(
            (item) =>
              item.agentId === removedConversation?.agentId &&
              item.title === "New chat",
          )
          .sort((a, b) => b.updatedAt - a.updatedAt)[0];

        if (emptyConversation) {
          touchConversation(emptyConversation.id);
          activeIdRef.current = emptyConversation.id;
          setActiveId(emptyConversation.id);
        } else {
          const createdId = createConversation(removedConversation?.agentId);
          activeIdRef.current = createdId;
        }
        return;
      }
    },
    [createConversation, touchConversation],
  );

  const value = useMemo<ConversationsValue>(
    () => ({
      conversations,
      activeId,
      ready,
      createConversation,
      clearAllConversations,
      removeAgentConversations,
      selectOrCreateEmptyConversation,
      syncAgentConversations,
      selectConversation,
      renameConversation,
      setGeneratedTitle,
      toggleStar,
      removeConversation,
      touchConversation,
    }),
    [
      activeId,
      conversations,
      clearAllConversations,
      createConversation,
      removeAgentConversations,
      selectOrCreateEmptyConversation,
      syncAgentConversations,
      ready,
      removeConversation,
      renameConversation,
      setGeneratedTitle,
      selectConversation,
      toggleStar,
      touchConversation,
    ],
  );

  return (
    <ConversationsContext value={value}>{children}</ConversationsContext>
  );
}

export function useConversations() {
  const context = use(ConversationsContext);
  if (!context) {
    throw new Error("useConversations must be used within a ConversationsProvider");
  }
  return context;
}
