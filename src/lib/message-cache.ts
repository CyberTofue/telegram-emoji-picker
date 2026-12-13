import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ChatMessage } from "@/components/chat/types";

const KEY_PREFIX = "vortex.messages.";
/** Only the tail of a conversation is worth keeping on device. */
const MAX_CACHED = 120;

function keyFor(conversationId: number, agentId?: number) {
  const agentScope = agentId == null ? "unassigned" : String(agentId);
  return `${KEY_PREFIX}${agentScope}.${conversationId}`;
}

export async function loadCachedMessages(
  conversationId: number,
  agentId?: number,
): Promise<ChatMessage[]> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(conversationId, agentId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    return parsed.filter((message) => {
      if (typeof message?.id !== "string") return false;
      if (typeof message?.content !== "string") return false;
      // Legend List rejects duplicate keys, so a corrupted cache must not reintroduce them.
      if (seen.has(message.id)) return false;
      seen.add(message.id);
      return true;
    });
  } catch {
    return [];
  }
}

export async function saveCachedMessages(
  conversationId: number,
  messages: ChatMessage[],
  agentId?: number,
) {
  try {
    const trimmed = messages
      .filter((message) => message.content.trim().length > 0)
      .slice(-MAX_CACHED);
    await AsyncStorage.setItem(
      keyFor(conversationId, agentId),
      JSON.stringify(trimmed),
    );
  } catch {
    // A failed cache write must never break the conversation.
  }
}

export async function clearCachedMessages(
  conversationId: number,
  agentId?: number,
) {
  try {
    await AsyncStorage.removeItem(keyFor(conversationId, agentId));
  } catch {
    // Ignore: the cache is best effort.
  }
}
