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
  createAgent as createAgentRequest,
  deleteAgent as deleteAgentRequest,
  getAgent,
  getAgentConversations,
  getAgents,
  updateAgent as updateAgentRequest,
  type VortexAgent,
  type VortexAgentInput,
  type VortexAgentPatch,
} from "./vortex";
import { getAgentTheme, type AgentTheme } from "./agent-theme";
import {
  getRandomAgentBody,
  isAgentBodyVariant,
  type AgentBodyVariant,
} from "./agent-body";
import { useConversations } from "./conversations-store";

const ACTIVE_AGENT_KEY = "vortex.activeAgent.v1";
const AGENT_BODIES_KEY = "vortex.agentBodies.v1";

export type ManagedAgent = VortexAgent & {
  conversationIds: number[];
  theme: AgentTheme;
  body: AgentBodyVariant;
};

type AgentsValue = {
  agents: ManagedAgent[];
  activeAgentId: number | null;
  ready: boolean;
  loading: boolean;
  error: Error | null;
  refreshAgents: () => Promise<ManagedAgent[]>;
  getAgentDetails: (id: number) => Promise<VortexAgent>;
  createAgent: (agent: VortexAgentInput) => Promise<void>;
  updateAgent: (id: number, patch: VortexAgentPatch) => Promise<void>;
  deleteAgent: (id: number) => Promise<void>;
  selectAgent: (id: number) => void;
  selectAgentConversation: (agentId: number, conversationId: number) => void;
};

const AgentsContext = createContext<AgentsValue | null>(null);

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

function parseAgentBodies(value: string | null) {
  if (!value) return {} as Record<string, AgentBodyVariant>;
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {} as Record<string, AgentBodyVariant>;
    }
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(([, body]) =>
        isAgentBodyVariant(body),
      ),
    ) as Record<string, AgentBodyVariant>;
  } catch (caught) {
    console.warn("Could not read saved agent avatar assignments", caught);
    return {} as Record<string, AgentBodyVariant>;
  }
}

export function AgentsProvider({ children }: { children: ReactNode }) {
  const {
    conversations,
    activeId,
    ready: conversationsReady,
    selectOrCreateEmptyConversation,
    selectConversation,
    removeAgentConversations,
    syncAgentConversations,
    touchConversation,
  } = useConversations();
  const [agents, setAgents] = useState<ManagedAgent[]>([]);
  const [activeAgentId, setActiveAgentId] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const activeAgentRef = useRef<number | null>(null);
  const conversationsRef = useRef(conversations);
  const activeConversationIdRef = useRef(activeId);
  const agentsRef = useRef<ManagedAgent[]>([]);
  const initializedStartupChatRef = useRef(false);

  useEffect(() => {
    activeAgentRef.current = activeAgentId;
  }, [activeAgentId]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    activeConversationIdRef.current = activeId;
  }, [activeId]);

  const refreshAgents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getAgents();
      if (!Array.isArray(response.agents)) {
        throw new Error("The agents endpoint returned an invalid response.");
      }

      const conversationLists = await Promise.all(
        response.agents.map((agent) => getAgentConversations(agent.id)),
      );
      const links = conversationLists.map((item, index) => {
        const requestedAgentId = response.agents[index].id;
        if (
          item.agent_id !== requestedAgentId ||
          !Array.isArray(item.conversation_ids)
        ) {
          throw new Error(
            `The conversations endpoint returned invalid ownership data for agent ${requestedAgentId}.`,
          );
        }
        return {
          agentId: requestedAgentId,
          conversationIds: item.conversation_ids,
        };
      });
      const bodyAssignments = parseAgentBodies(
        await AsyncStorage.getItem(AGENT_BODIES_KEY),
      );
      for (const agent of response.agents) {
        if (!agent.is_main && !bodyAssignments[String(agent.id)]) {
          bodyAssignments[String(agent.id)] = getRandomAgentBody();
        }
      }
      await AsyncStorage.setItem(
        AGENT_BODIES_KEY,
        JSON.stringify(bodyAssignments),
      );
      const ids = response.agents.map((agent) => agent.id);
      const mainAgentId =
        response.agents.find((agent) => agent.is_main)?.id ??
        response.agents[0]?.id ??
        null;

      syncAgentConversations(links, ids, mainAgentId);
      const nextAgents = response.agents.map((agent, index) => ({
        ...agent,
        conversationIds: conversationLists[index].conversation_ids,
        theme: getAgentTheme(agent.id, agent.is_main),
        body: agent.is_main
          ? "bot"
          : bodyAssignments[String(agent.id)],
      }));
      agentsRef.current = nextAgents;
      setAgents(nextAgents);

      let selectedAgentId = activeAgentRef.current;
      if (selectedAgentId == null || !ids.includes(selectedAgentId)) {
        const savedId = await AsyncStorage.getItem(ACTIVE_AGENT_KEY);
        const savedAgentId = savedId ? Number(savedId) : null;
        selectedAgentId =
          savedAgentId != null && ids.includes(savedAgentId)
            ? savedAgentId
            : mainAgentId;
      }
      if (!initializedStartupChatRef.current && selectedAgentId != null) {
        const activeConversation = conversationsRef.current.find(
          (conversation) => conversation.id === activeConversationIdRef.current,
        );
        if (activeConversation?.agentId !== selectedAgentId) {
          const agentConversation = conversationsRef.current
            .filter((conversation) => conversation.agentId === selectedAgentId)
            .sort((a, b) => b.updatedAt - a.updatedAt)[0];
          if (agentConversation) {
            touchConversation(agentConversation.id);
            selectConversation(agentConversation.id);
          } else {
            selectOrCreateEmptyConversation(selectedAgentId);
          }
        }
        initializedStartupChatRef.current = true;
      }
      setActiveAgentId(selectedAgentId);
      activeAgentRef.current = selectedAgentId;
      if (selectedAgentId != null) {
        await AsyncStorage.setItem(ACTIVE_AGENT_KEY, String(selectedAgentId));
      }
      return nextAgents;
    } catch (caught) {
      const nextError = toError(caught);
      setError(nextError);
      throw nextError;
    } finally {
      setReady(true);
      setLoading(false);
    }
  }, [
    selectConversation,
    selectOrCreateEmptyConversation,
    syncAgentConversations,
    touchConversation,
  ]);

  useEffect(() => {
    if (!conversationsReady) return;
    void Promise.resolve()
      .then(() => refreshAgents())
      .catch((caught: unknown) => {
        console.error("Failed to load Vortex agents", caught);
      });
  }, [conversationsReady, refreshAgents]);

  const selectAgent = useCallback(
    (id: number) => {
      if (!agentsRef.current.some((agent) => agent.id === id)) {
        throw new Error(`Unknown agent: ${id}`);
      }
      const activeConversation = conversationsRef.current.find(
        (conversation) => conversation.id === activeId,
      );
      if (
        activeAgentRef.current === id &&
        activeConversation?.agentId === id
      ) {
        return;
      }
      setActiveAgentId(id);
      activeAgentRef.current = id;
      void AsyncStorage.setItem(ACTIVE_AGENT_KEY, String(id)).catch((caught) => {
        setError(toError(caught));
      });
      const agentConversation = conversationsRef.current
        .filter((conversation) => conversation.agentId === id)
        .sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (agentConversation) {
        touchConversation(agentConversation.id);
        selectConversation(agentConversation.id);
      } else {
        selectOrCreateEmptyConversation(id);
      }
    },
    [
      activeId,
      selectConversation,
      selectOrCreateEmptyConversation,
      touchConversation,
    ],
  );

  const selectAgentConversation = useCallback(
    (agentId: number, conversationId: number) => {
      const conversation = conversationsRef.current.find(
        (item) => item.id === conversationId,
      );
      if (!conversation || conversation.agentId !== agentId) {
        throw new Error("The conversation does not belong to this agent.");
      }
      setActiveAgentId(agentId);
      activeAgentRef.current = agentId;
      void AsyncStorage.setItem(ACTIVE_AGENT_KEY, String(agentId)).catch(
        (caught) => setError(toError(caught)),
      );
      touchConversation(conversationId);
      selectConversation(conversationId);
    },
    [selectConversation, touchConversation],
  );

  const createAgent = useCallback(
    async (agent: VortexAgentInput) => {
      setError(null);
      const previousAgentIds = new Set(agentsRef.current.map((item) => item.id));
      await createAgentRequest(agent);
      const updatedAgents = await refreshAgents();
      const createdAgent = updatedAgents.find(
        (item) => !previousAgentIds.has(item.id),
      );
      if (createdAgent) selectAgent(createdAgent.id);
    },
    [refreshAgents, selectAgent],
  );

  const updateAgent = useCallback(
    async (id: number, patch: VortexAgentPatch) => {
      setError(null);
      await updateAgentRequest(id, patch);
      await refreshAgents();
    },
    [refreshAgents],
  );

  const deleteAgent = useCallback(
    async (id: number) => {
      setError(null);
      try {
        const agent =
          agentsRef.current.find((item) => item.id === id) ?? (await getAgent(id));
        if (agent.is_main) {
          throw new Error("The main agent cannot be deleted.");
        }
        const wasActive = activeAgentRef.current === id;
        const conversationLink = await getAgentConversations(id);
        if (
          conversationLink.agent_id !== id ||
          !Array.isArray(conversationLink.conversation_ids)
        ) {
          throw new Error(
            `The conversations endpoint returned invalid ownership data for agent ${id}.`,
          );
        }

        await removeAgentConversations(id, conversationLink.conversation_ids);
        await deleteAgentRequest(id);
        const updatedAgents = await refreshAgents();
        if (wasActive) {
          const nextAgent =
            updatedAgents.find((agent) => agent.is_main) ?? updatedAgents[0];
          if (nextAgent) selectAgent(nextAgent.id);
        }
      } catch (caught) {
        const nextError = toError(caught);
        setError(nextError);
        throw nextError;
      }
    },
    [refreshAgents, removeAgentConversations, selectAgent],
  );

  const value = useMemo<AgentsValue>(
    () => ({
      agents,
      activeAgentId,
      ready,
      loading,
      error,
      refreshAgents,
      getAgentDetails: getAgent,
      createAgent,
      updateAgent,
      deleteAgent,
      selectAgent,
      selectAgentConversation,
    }),
    [
      activeAgentId,
      agents,
      createAgent,
      deleteAgent,
      error,
      loading,
      ready,
      refreshAgents,
      selectAgent,
      selectAgentConversation,
      updateAgent,
    ],
  );

  return <AgentsContext value={value}>{children}</AgentsContext>;
}

export function useAgents() {
  const context = use(AgentsContext);
  if (!context) {
    throw new Error("useAgents must be used within an AgentsProvider");
  }
  return context;
}
