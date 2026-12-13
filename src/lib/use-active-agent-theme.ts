import { useAgents } from "@/lib/agents-store";
import { useConversations } from "@/lib/conversations-store";
import { VORTEX_AGENT_THEME } from "@/lib/agent-theme";

export function useActiveAgentTheme() {
  const { activeId, conversations } = useConversations();
  const { agents } = useAgents();
  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeId,
  );
  const activeAgent = agents.find(
    (agent) => agent.id === activeConversation?.agentId,
  );

  return (
    activeAgent?.theme ??
    agents.find((agent) => agent.is_main)?.theme ??
    VORTEX_AGENT_THEME
  );
}
