export const AGENT_BODY_VARIANTS = ["bot", "star"] as const;

export type AgentBodyVariant = (typeof AGENT_BODY_VARIANTS)[number];

export function isAgentBodyVariant(value: unknown): value is AgentBodyVariant {
  return AGENT_BODY_VARIANTS.some((variant) => variant === value);
}

export function getRandomAgentBody(): AgentBodyVariant {
  const index = Math.floor(Math.random() * AGENT_BODY_VARIANTS.length);
  return AGENT_BODY_VARIANTS[index];
}
