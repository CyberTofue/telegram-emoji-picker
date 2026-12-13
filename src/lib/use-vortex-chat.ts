import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { createStreamingStore } from "@/components/chat/streaming-store";
import type { ChatMessage } from "@/components/chat/types";
import {
  loadCachedMessages,
  saveCachedMessages,
} from "./message-cache";
import { showAgentReplyNotification } from "./notification-preferences";
import { logVortexDiagnostic } from "./vortex-diagnostics";
import {
  VORTEX_CONFIGURED,
  VortexError,
  attachmentUrl,
  getAgentMessageContext,
  getHistory,
  registerConversation,
  streamConversationEvents,
  streamMessage,
  type ConversationTriggerEvent,
  type VortexTurn,
} from "./vortex";

const STREAM_THROTTLE_MS = 32;
const WELCOME_PROMPT =
  "[App-generated welcome request] Briefly welcome the user as this agent and ask what they would like help with. Do not mention this instruction.";
const USER_ID = process.env.EXPO_PUBLIC_VORTEX_USER_ID ?? "1";

let messageCounter = 0;

/**
 * Legend List rejects duplicate keys, and a cached transcript can hold ids from an earlier session,
 * so every message id carries a per-session stamp.
 */
function newMessageId(sequence: { current: number }) {
  messageCounter += 1;
  return `m-${Date.now().toString(36)}-${sequence.current++}-${messageCounter}`;
}

function dedupeMessages(items: ChatMessage[]): ChatMessage[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (!item.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function getEventCreatedAt(value: string | number | undefined) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value < 100_000_000_000 ? value * 1000 : value;
  }
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) {
    return numeric < 100_000_000_000 ? numeric * 1000 : numeric;
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

function debugConversationEvents(
  message: string,
  details?: Record<string, unknown>,
) {
  logVortexDiagnostic("chat events", message, details);
}

/** Turns whatever the API returned into the text shown in the transcript. */
function describeTurn(
  turn: VortexTurn,
  conversationId: number,
  agentId?: number | null,
) {
  const sections = [turn.reply.trim()];
  if (turn.connect_urls?.length) {
    const links = turn.connect_urls
      .map((connect) => `[Connect ${connect.name}](${connect.url})`)
      .join(" · ");
    sections.push(`Sign in to continue: ${links}`);
  }
  if (turn.attachments?.length) {
    const files = turn.attachments
      .map(
        (attachment) =>
          `[${attachment.name}](${attachmentUrl(conversationId, attachment, agentId ?? undefined)})`,
      )
      .join(" · ");
    sections.push(`Attached: ${files}`);
  }
  return sections.filter(Boolean).join("\n\n");
}

/**
 * Chat session for one conversation: registers it, loads the server-side history, streams turns over
 * SSE, and marks a conversation used as soon as the user sends a message.
 */
export function useVortexChat({
  conversationId,
  agentId,
  agentName = "Vortex",
  isMainAgent = true,
  enabled = true,
  onUserMessage,
}: {
  conversationId: number | null;
  agentId?: number | null;
  agentName?: string;
  isMainAgent?: boolean;
  enabled?: boolean;
  onUserMessage?: (prompt: string) => void;
}) {
  const conversationKey = `${agentId ?? "none"}:${conversationId ?? "none"}`;
  const messageContext = useMemo(
    () =>
      getAgentMessageContext(
        agentName,
        isMainAgent,
        agentId ?? undefined,
        conversationId ?? undefined,
      ),
    [agentId, agentName, conversationId, isMainAgent],
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const streamingStore = useMemo(
    () => createStreamingStore(conversationKey),
    [conversationKey],
  );
  const streamingRef = useRef("");
  const throttleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  const userHasSentForConversationRef = useRef<number | null>(null);
  const welcomedConversationIdsRef = useRef(new Set<number>());
  const receivedRunIdsRef = useRef(new Set<number>());
  const historyBaselineRef = useRef<{
    key: string;
    messages: ChatMessage[];
  } | null>(null);
  const [historyReadyFor, setHistoryReadyFor] = useState<string | null>(null);
  const activeConversationKeyRef = useRef(conversationKey);
  useLayoutEffect(() => {
    activeConversationKeyRef.current = conversationKey;
  }, [conversationKey]);
  const flush = useCallback(() => {
    if (!throttleRef.current) {
      throttleRef.current = setTimeout(() => {
        streamingStore.set(streamingRef.current);
        throttleRef.current = null;
      }, STREAM_THROTTLE_MS);
    }
  }, [streamingStore]);

  // Resetting during render avoids a frame of the previous conversation's messages.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  if (loadedFor !== conversationKey) {
    setLoadedFor(conversationKey);
    setHistoryReadyFor(null);
    setMessages([]);
    setInput("");
    setIsGenerating(false);
    setError(null);
  }

  // Abort any active stream when switching conversations.
  useEffect(() => {
    if (throttleRef.current) {
      clearTimeout(throttleRef.current);
      throttleRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    streamingRef.current = "";
    streamingStore.set("");
  }, [conversationId, streamingStore]);

  // Load local/server history before optionally asking the agent for a real welcome turn.
  useEffect(() => {
    if (!enabled || !VORTEX_CONFIGURED || conversationId == null) return;
    let cancelled = false;
    let welcomeController: AbortController | null = null;
    void (async () => {
      try {
        const cached = await loadCachedMessages(conversationId, agentId ?? undefined);
        if (cancelled) return;
        if (cached.some((message) => message.role === "user")) {
          userHasSentForConversationRef.current = conversationId;
        }
        if (cached.some((message) => message.id === `welcome-${conversationId}`)) {
          welcomedConversationIdsRef.current.add(conversationId);
        }
        if (cached.length > 0) {
          setMessages((current) =>
            current.length > 0 ? current : dedupeMessages(cached),
          );
        }

        await registerConversation(conversationId, agentId ?? undefined);
        if (cancelled) return;
        const history = await getHistory(conversationId);
        if (cancelled) return;
        if (!Array.isArray(history)) {
          throw new Error("The conversation history endpoint returned an invalid response.");
        }

        const welcomePromptIndexes = new Set<number>();
        const welcomeReplyIndexes = new Set<number>();
        history.forEach((entry, index) => {
          if (entry.role === "user" && entry.text.trim() === WELCOME_PROMPT) {
            welcomePromptIndexes.add(index);
            if (history[index + 1]?.role === "assistant") {
              welcomeReplyIndexes.add(index + 1);
            }
          }
        });
        const hasUserResponse = history.some(
          (entry, index) =>
            entry.role !== "assistant" && !welcomePromptIndexes.has(index),
        );
        if (hasUserResponse) {
          userHasSentForConversationRef.current = conversationId;
        }
        if (welcomeReplyIndexes.size > 0) {
          welcomedConversationIdsRef.current.add(conversationId);
        }

        const cachedById = new Map(cached.map((message) => [message.id, message]));
        const next = dedupeMessages(
          history.flatMap((entry, index) => {
            if (welcomePromptIndexes.has(index)) return [];
            const id = welcomeReplyIndexes.has(index)
              ? `welcome-${conversationId}`
              : `h-${conversationId}-${index}`;
            const createdAt =
              entry.createdAt ?? cachedById.get(id)?.createdAt;
            return [
              {
                id,
                role: (entry.role === "assistant" ? "assistant" : "user") as
                  | "assistant"
                  | "user",
                content: entry.text,
                ...(createdAt == null ? {} : { createdAt }),
              },
            ];
          }),
        );
        historyBaselineRef.current = { key: conversationKey, messages: next };
        debugConversationEvents("Conversation history loaded", {
          conversationId,
          historyEntryCount: history.length,
          messageCount: next.length,
        });
        setMessages((current) => {
          // Don't clobber an active local turn if the user already sent a message.
          return current.some((message) => message.id.startsWith("m-"))
            ? current
            : next;
        });
        setHistoryReadyFor(conversationKey);
        if (
          next.length > 0 &&
          userHasSentForConversationRef.current !== conversationId
        ) {
          void saveCachedMessages(conversationId, next, agentId ?? undefined);
        }

        const onlyWelcomeHistory = history.every(
          (_entry, index) =>
            welcomePromptIndexes.has(index) || welcomeReplyIndexes.has(index),
        );
        if (
          onlyWelcomeHistory &&
          userHasSentForConversationRef.current !== conversationId &&
          !welcomedConversationIdsRef.current.has(conversationId)
        ) {
          const welcomeId = `welcome-${conversationId}`;
          welcomeController = new AbortController();
          abortRef.current = welcomeController;
          streamingRef.current = "";
          streamingStore.set("");
          setIsGenerating(true);
          setMessages((current) =>
            current.some((message) => message.id === welcomeId)
              ? current
              : [
                  ...current,
                  {
                    id: welcomeId,
                    role: "assistant",
                    content: "",
                    createdAt: Date.now(),
                  },
                ],
          );

          const turn = await streamMessage(conversationId, WELCOME_PROMPT, {
            signal: welcomeController.signal,
            context: messageContext,
            onDelta: (delta) => {
              if (cancelled) return;
              streamingRef.current += delta;
              flush();
            },
          });
          if (cancelled || welcomeController.signal.aborted) return;
          if (throttleRef.current) {
            clearTimeout(throttleRef.current);
            throttleRef.current = null;
          }
          const content = describeTurn(turn, conversationId, agentId);
          const createdAt = Date.now();
          streamingStore.set("");
          streamingRef.current = "";
          welcomedConversationIdsRef.current.add(conversationId);
          setMessages((current) =>
            current.map((message) =>
              message.id === welcomeId
                ? { ...message, content, createdAt }
                : message,
            ),
          );
        }
      } catch (caught) {
        if (cancelled) return;
        setError(caught as Error);
        if (welcomeController && !welcomeController.signal.aborted) {
          const welcomeId = `welcome-${conversationId}`;
          const errorMessage =
            caught instanceof Error
              ? caught.message
              : "The agent could not start this conversation.";
          setMessages((current) =>
            current.map((message) =>
              message.id === welcomeId
                ? {
                    ...message,
                    id: `welcome-error-${conversationId}`,
                    content: errorMessage,
                  }
                : message,
            ),
          );
        }
      } finally {
        if (welcomeController && abortRef.current === welcomeController) {
          abortRef.current = null;
          setIsGenerating(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      welcomeController?.abort();
    };
  }, [
    agentId,
    conversationKey,
    conversationId,
    enabled,
    flush,
    messageContext,
    streamingStore,
  ]);

  useEffect(() => {
    if (
      !enabled ||
      !VORTEX_CONFIGURED ||
      conversationId == null ||
      historyReadyFor !== conversationKey
    ) {
      debugConversationEvents("Event stream not started", {
        enabled,
        apiConfigured: VORTEX_CONFIGURED,
        conversationId,
        historyReady: historyReadyFor === conversationKey,
      });
      return;
    }

    let cancelled = false;
    let lastEventId: string | null = null;
    let replayingMissedEvents = false;
    let cursorWrite = Promise.resolve();
    let reconnectDelay = 1_000;
    let loggedFailure = false;
    const controller = new AbortController();
    const cursorKey = `vortex.conversation-events.v1.${USER_ID}.${conversationId}`;

    const delay = (milliseconds: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

    const handleEvent = (
      event: ConversationTriggerEvent,
      eventId: string | null,
    ) => {
      loggedFailure = false;
      reconnectDelay = 1_000;
      debugConversationEvents("Received trigger event", {
        conversationId: event.conversation_id,
        runId: event.run_id,
        eventId,
        status: event.status,
        hasReply: Boolean(event.reply?.trim()),
      });
      if (event.conversation_id !== conversationId) {
        debugConversationEvents("Rejected event for a different conversation", {
          expectedConversationId: conversationId,
          receivedConversationId: event.conversation_id,
        });
        console.error(
          `Ignoring trigger event for conversation ${event.conversation_id} on ${conversationId}.`,
        );
        return;
      }
      if (eventId != null) {
        lastEventId = eventId;
        cursorWrite = cursorWrite
          .then(() => AsyncStorage.setItem(cursorKey, eventId))
          .catch((error: unknown) => {
            console.warn("Could not save the conversation event cursor.", error);
          });
      }
      if (event.status !== "ok" || !event.reply?.trim()) {
        debugConversationEvents("Event has no successful reply", {
          runId: event.run_id,
          status: event.status,
        });
        return;
      }
      if (receivedRunIdsRef.current.has(event.run_id)) {
        debugConversationEvents("Ignored duplicate run event", {
          runId: event.run_id,
        });
        return;
      }
      receivedRunIdsRef.current.add(event.run_id);

      const reply = event.reply.trim();
      const createdAt = getEventCreatedAt(event.finished_at) ?? Date.now();
      const alreadyInHistory =
        historyBaselineRef.current?.key === conversationKey &&
        historyBaselineRef.current.messages.some(
          (message) =>
            message.role === "assistant" &&
            message.content.trim() === reply &&
            (message.createdAt == null ||
              Math.abs(message.createdAt - createdAt) < 60_000),
        );
      debugConversationEvents(
        alreadyInHistory
          ? "Reply already exists in loaded history"
          : "Queueing reply for the active transcript",
        {
          conversationId,
          runId: event.run_id,
          replyLength: reply.length,
          createdAt,
        },
      );
      setMessages((current) => {
        if (alreadyInHistory) return current;
        if (
          current.some(
            (message) =>
              message.id === `trigger-${event.run_id}` ||
              (message.role === "assistant" &&
                message.content.trim() === reply &&
                message.createdAt != null &&
                Math.abs(message.createdAt - createdAt) < 60_000),
          )
        ) {
          debugConversationEvents("Reply already exists in current transcript", {
            conversationId,
            runId: event.run_id,
          });
          return current;
        }
        return [
          ...current,
          {
            id: `trigger-${event.run_id}`,
            role: "assistant",
            content: reply,
            createdAt,
          },
        ];
      });
      if (!alreadyInHistory || replayingMissedEvents) {
        debugConversationEvents("Requesting a local reply notification", {
          conversationId,
          runId: event.run_id,
          replayingMissedEvents,
        });
        void showAgentReplyNotification({
          title: `${isMainAgent ? "Vortex" : agentName} replied`,
          body: reply.slice(0, 240),
          data: {
            notificationId: `trigger-${event.run_id}`,
            conversationId,
            ...(agentId == null ? {} : { agentId }),
          },
        }).catch((notificationError: unknown) => {
          console.warn(
            `Could not notify about trigger run ${event.run_id}.`,
            notificationError,
          );
        });
      }
    };

    const connect = async () => {
      try {
        const savedCursor = await AsyncStorage.getItem(cursorKey);
        if (savedCursor != null && !/^\d+$/.test(savedCursor)) {
          console.warn("Ignoring an invalid saved conversation event cursor.");
        } else {
          lastEventId = savedCursor;
        }
        replayingMissedEvents = lastEventId != null;
        debugConversationEvents("Loaded event cursor", {
          conversationId,
          lastEventId,
          replayingMissedEvents,
        });
      } catch (error) {
        console.warn("Could not read the conversation event cursor.", error);
      }

      while (!cancelled) {
        try {
          debugConversationEvents("Connecting to conversation event stream", {
            conversationId,
            lastEventId,
          });
          await streamConversationEvents(conversationId, {
            signal: controller.signal,
            lastEventId,
            onEvent: handleEvent,
          });
          if (cancelled) return;
          throw new Error("The conversation event stream ended unexpectedly.");
        } catch (error) {
          if (cancelled || controller.signal.aborted) return;
          debugConversationEvents("Event stream connection failed", {
            conversationId,
            lastEventId,
            reconnectDelay,
            errorName: error instanceof Error ? error.name : "UnknownError",
            ...(error instanceof VortexError ? { errorStatus: error.status } : {}),
          });
          if (!loggedFailure) {
            console.warn("Conversation event stream disconnected; reconnecting.", error);
            loggedFailure = true;
          }
          await delay(reconnectDelay);
          reconnectDelay = Math.min(reconnectDelay * 2, 30_000);
        }
      }
    };

    void connect();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    agentId,
    agentName,
    conversationId,
    conversationKey,
    enabled,
    historyReadyFor,
    isMainAgent,
  ]);

  // Keep the on-device transcript in step with what is on screen.
  useEffect(() => {
    if (conversationId == null || messages.length === 0) return;
    const cacheableMessages = messages.filter(
      (message) => message.id !== `welcome-error-${conversationId}`,
    );
    if (
      cacheableMessages.length === 0 ||
      !cacheableMessages.some((message) => message.content.trim()) ||
      (cacheableMessages.some(
        (message) => message.id === `welcome-${conversationId}`,
      ) && !welcomedConversationIdsRef.current.has(conversationId))
    ) {
      return;
    }
    const timer = setTimeout(
      () =>
        void saveCachedMessages(
          conversationId,
          cacheableMessages,
          agentId ?? undefined,
        ),
      400,
    );
    return () => clearTimeout(timer);
  }, [agentId, conversationId, messages]);

  useEffect(
    () => () => {
      if (throttleRef.current) clearTimeout(throttleRef.current);
      abortRef.current?.abort();
    },
    [],
  );

  const onSend = useCallback(() => {
    const text = input.trim();
    if (
      !enabled ||
      !text ||
      isGenerating ||
      conversationId == null ||
      agentId == null
    ) {
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setError(null);
    userHasSentForConversationRef.current = conversationId;
    setInput("");
    setIsGenerating(true);
    streamingRef.current = "";
    streamingStore.set("");

    const createdAt = Date.now();
    const userMessage: ChatMessage = {
      id: newMessageId(sequence),
      role: "user",
      content: text,
      createdAt,
    };
    const assistantMessage: ChatMessage = {
      id: newMessageId(sequence),
      role: "assistant",
      content: "",
      createdAt,
    };
    setMessages((current) => [...current, userMessage, assistantMessage]);
    onUserMessage?.(text);

    const controller = new AbortController();
    abortRef.current = controller;
    const requestConversationKey = conversationKey;

    void (async () => {
      try {
        await registerConversation(conversationId, agentId);
        if (
          controller.signal.aborted ||
          activeConversationKeyRef.current !== requestConversationKey
        ) {
          return;
        }
        const turn = await streamMessage(conversationId, text, {
          signal: controller.signal,
          context: messageContext,
          onDelta: (delta) => {
            if (
              activeConversationKeyRef.current !== requestConversationKey
            ) {
              return;
            }
            streamingRef.current += delta;
            flush();
          },
        });
        if (
          controller.signal.aborted ||
          activeConversationKeyRef.current !== requestConversationKey
        ) {
          return;
        }
        if (throttleRef.current) {
          clearTimeout(throttleRef.current);
          throttleRef.current = null;
        }
        const content = describeTurn(turn, conversationId, agentId);
        const assistantCreatedAt = Date.now();
        streamingStore.set("");
        streamingRef.current = "";
        setMessages((current) =>
          activeConversationKeyRef.current !== requestConversationKey
            ? current
            : current.map((message) =>
                message.id === assistantMessage.id
                  ? { ...message, content, createdAt: assistantCreatedAt }
                  : message,
              ),
        );
        void showAgentReplyNotification({
          title: `${isMainAgent ? "Vortex" : agentName} replied`,
          body: content.slice(0, 240),
          data: {
            notificationId: assistantMessage.id,
            conversationId,
            ...(agentId == null ? {} : { agentId }),
          },
        }).catch((notificationError: unknown) => {
          console.warn("Could not show the agent reply notification.", notificationError);
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (caught) {
        if (throttleRef.current) {
          clearTimeout(throttleRef.current);
          throttleRef.current = null;
        }
        const failure = caught as VortexError | Error;
        // A turn the user cancelled has nothing to report.
        if (
          controller.signal.aborted ||
          activeConversationKeyRef.current !== requestConversationKey
        ) {
          setMessages((current) =>
            activeConversationKeyRef.current !== requestConversationKey
              ? current
              : current.filter(
                  (message) => message.id !== assistantMessage.id,
                ),
          );
        } else {
          const detail =
            failure instanceof VortexError && failure.status === 0
              ? "The agent API is not configured. Set the Vortex environment variables."
              : failure.message || "The agent could not answer. Try again.";
          setError(new Error(detail));
          streamingStore.set("");
          setMessages((current) =>
            activeConversationKeyRef.current !== requestConversationKey
              ? current
              : current.map((message) =>
                  message.id === assistantMessage.id
                    ? { ...message, content: detail }
                    : message,
                ),
          );
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          if (activeConversationKeyRef.current === requestConversationKey) {
            setIsGenerating(false);
          }
        }
      }
    })();
  }, [
    agentId,
    conversationKey,
    conversationId,
    enabled,
    flush,
    input,
    agentName,
    isMainAgent,
    messageContext,
    isGenerating,
    onUserMessage,
    streamingStore,
  ]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return {
    messages,
    input,
    setInput,
    isGenerating,
    onSend,
    stop,
    streamingStore,
    error:
      enabled && conversationId != null && !VORTEX_CONFIGURED
        ? new VortexError(
            0,
            "The agent API is not configured. Set the Vortex environment variables.",
          )
        : error,
    conversationId,
  };
}
