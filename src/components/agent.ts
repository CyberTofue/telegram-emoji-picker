export const AGENT_NAME = "Vortex";

export const AGENT_IMAGE = require("../../assets/images/vortex.png");
export const BOT_STAR_IMAGE = require("../../assets/images/bot-star.png");

export function getAgentDisplayName(
  agent?: { name: string; is_main: boolean } | null,
) {
  return !agent || agent.is_main ? AGENT_NAME : agent.name;
}
