import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { Platform } from "react-native";

import { useAgents } from "./agents-store";
import { useConversations } from "./conversations-store";
import { WEB_NOTIFICATION_OPEN_EVENT } from "./notification-preferences";

export function NotificationResponseRouter() {
  const { ready: agentsReady, selectAgentConversation } = useAgents();
  const {
    conversations,
    ready: conversationsReady,
    selectConversation,
  } = useConversations();
  const router = useRouter();
  const pendingConversationRef = useRef<Record<string, unknown> | null>(null);

  const openConversation = useCallback(
    (data: Record<string, unknown>) => {
      const conversationId = Number(data.conversationId);
      if (!Number.isInteger(conversationId) || conversationId < 1) return;
      if (!agentsReady || !conversationsReady) {
        pendingConversationRef.current = data;
        return;
      }
      const conversation = conversations.find(
        (item) => item.id === conversationId,
      );
      if (!conversation) return;
      try {
        if (conversation.agentId != null) {
          selectAgentConversation(conversation.agentId, conversation.id);
        } else {
          selectConversation(conversation.id);
        }
        router.replace("/");
      } catch (error) {
        console.error("Could not open the conversation from its notification.", error);
      }
    },
    [
      agentsReady,
      conversations,
      conversationsReady,
      router,
      selectAgentConversation,
      selectConversation,
    ],
  );

  useEffect(() => {
    if (!agentsReady || !conversationsReady || !pendingConversationRef.current) {
      return;
    }
    const data = pendingConversationRef.current;
    pendingConversationRef.current = null;
    openConversation(data);
  }, [agentsReady, conversationsReady, openConversation]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        openConversation(response.notification.request.content.data ?? {});
      },
    );
    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse) {
      openConversation(lastResponse.notification.request.content.data ?? {});
      Notifications.clearLastNotificationResponse();
    }
    return () => subscription.remove();
  }, [openConversation]);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail === "object" && detail !== null) {
        openConversation(detail as Record<string, unknown>);
      }
    };
    window.addEventListener(WEB_NOTIFICATION_OPEN_EVENT, listener);
    return () => window.removeEventListener(WEB_NOTIFICATION_OPEN_EVENT, listener);
  }, [openConversation]);

  return null;
}
