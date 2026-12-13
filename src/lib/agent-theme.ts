export type AgentTheme = {
  color: string;
  foregroundColor: string;
};

export const VORTEX_AGENT_THEME: AgentTheme = {
  color: "#FFFFFF",
  foregroundColor: "#000000",
};

export function getAgentTheme(_agentId: number, _isMain: boolean): AgentTheme {
  return VORTEX_AGENT_THEME;
}
