import {
  ChatProvider,
  Conversation,
  ConversationScrollButton,
  Message,
  MessageResponse,
  PromptInput,
  PromptInputAction,
  PromptInputBody,
  PromptInputSubmit,
  PromptInputTextarea,
  StreamingMessage,
  createStreamingStore,
  type ChatMessage,
} from "@/components/chat";
import { Icon } from "@/components/icon";
import { MainHeader } from "@/components/main-header";
import { useVortexChat } from "@/lib/use-vortex-chat";
import { useConversations } from "@/lib/conversations-store";
import { useAgents } from "@/lib/agents-store";
import { formatConversationDateLabels } from "@/lib/conversation-date";
import { generateConversationTitle, VORTEX_CONFIGURED } from "@/lib/vortex";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { Plus } from "lucide-react-native";
import { Text, View } from "react-native";
import { useCallback, useMemo, useRef, useState } from "react";

const USE_MOCK = process.env.EXPO_PUBLIC_MOCK_AI === "1";

let mockMessageCounter = 0;
function nextMockMessageId() {
  mockMessageCounter += 1;
  return `mock-${Date.now().toString(36)}-${mockMessageCounter}`;
}

// Throttle interval for streaming UI updates (~30fps)
const STREAMING_THROTTLE_MS = 32;

const MOCK_RESPONSES = [
  "That's a great question! Here's what I think:\n\nThe key insight is that **simplicity** often beats complexity. When you break down the problem into smaller pieces, the solution becomes much clearer.\n\n```javascript\nconst answer = problems\n  .map(simplify)\n  .reduce(combine, []);\n```\n\nHope that helps!",
  "I'd be happy to help with that. Let me walk you through it step by step:\n\n1. **First**, identify the core requirements\n2. **Then**, design the interface\n3. **Finally**, implement and test\n\nThe most important thing is to start simple and iterate. You can always add more features later.",
  "Interesting! Here's a quick overview:\n\n> The best code is the code you don't have to write.\n\nThat said, when you *do* need to write code, keep these principles in mind:\n\n- **Readability** over cleverness\n- **Composition** over inheritance\n- **Explicit** over implicit\n\nLet me know if you want me to dive deeper into any of these!",
  "Sure thing! Here's a concise answer:\n\nThe approach I'd recommend is to use a **streaming architecture** where data flows through the system in real-time. This gives you:\n\n- Lower latency\n- Better resource utilization\n- Simpler error handling\n\n```python\nasync for chunk in stream:\n    process(chunk)\n```\n\nWant me to elaborate on any part?",
];

type MockSession = {
  messages: ChatMessage[];
  input: string;
  isGenerating: boolean;
};

const EMPTY_MOCK_SESSION: MockSession = {
  messages: [],
  input: "",
  isGenerating: false,
};

async function mockStreamResponse(
  text: string,
  onToken: (token: string) => void,
  signal?: AbortSignal,
) {
  const words = text.split(/(?<=\s)/);
  for (const word of words) {
    if (signal?.aborted) return;
    await new Promise((r) => setTimeout(r, 30 + Math.random() * 40));
    onToken(word);
  }
}

function ChatLoadError({ error }: { error: Error }) {
  return (
    <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
      <Text className="text-sm text-red-500">{error.message}</Text>
    </View>
  );
}

function useMockChat({
  conversationId,
  agentId,
  onUserMessage,
}: {
  conversationId: number | null;
  agentId?: number;
  onUserMessage: (prompt: string) => void;
}) {
  const [sessions, setSessions] = useState<Record<string, MockSession>>({});
  const conversationKey = `${agentId ?? "none"}:${conversationId ?? "none"}`;
  const session = sessions[conversationKey] ?? EMPTY_MOCK_SESSION;
  const streamingStore = useMemo(
    () => createStreamingStore(conversationKey),
    [conversationKey],
  );
  const mockIndexRef = useRef(0);

  const setInput = useCallback(
    (input: string) => {
      setSessions((current) => ({
        ...current,
        [conversationKey]: {
          ...(current[conversationKey] ?? EMPTY_MOCK_SESSION),
          input,
        },
      }));
    },
    [conversationKey],
  );

  const handleSend = useCallback(() => {
    const text = session.input.trim();
    if (!text || session.isGenerating || conversationId == null) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const userMessage: ChatMessage = {
      id: nextMockMessageId(),
      role: "user",
      content: text,
      createdAt: Date.now(),
    };

    const assistantMessage: ChatMessage = {
      id: nextMockMessageId(),
      role: "assistant",
      content: "",
      createdAt: Date.now(),
    };

    setSessions((current) => {
      const currentSession =
        current[conversationKey] ?? EMPTY_MOCK_SESSION;
      return {
        ...current,
        [conversationKey]: {
          messages: [
            ...currentSession.messages,
            userMessage,
            assistantMessage,
          ],
          input: "",
          isGenerating: true,
        },
      };
    });
    onUserMessage(text);

    streamingStore.set("");

    let response = "";
    let throttle: ReturnType<typeof setTimeout> | null = null;
    const mockText =
      MOCK_RESPONSES[mockIndexRef.current % MOCK_RESPONSES.length];
    mockIndexRef.current++;

    void mockStreamResponse(mockText, (token) => {
      response += token;
      if (throttle == null) {
        throttle = setTimeout(() => {
          streamingStore.set(response);
          throttle = null;
        }, STREAMING_THROTTLE_MS);
      }
    })
      .catch((caught: unknown) => {
        console.error("Generation error:", caught);
        response = "Error generating response";
      })
      .finally(() => {
        if (throttle != null) clearTimeout(throttle);
        streamingStore.set("");
        setSessions((current) => {
          const currentSession =
            current[conversationKey] ?? EMPTY_MOCK_SESSION;
          return {
            ...current,
            [conversationKey]: {
              ...currentSession,
              messages: currentSession.messages.map((message) =>
                message.id === assistantMessage.id
                  ? { ...message, content: response, createdAt: Date.now() }
                  : message,
              ),
              isGenerating: false,
            },
          };
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      });
  }, [
    conversationId,
    conversationKey,
    onUserMessage,
    session,
    streamingStore,
  ]);

  return {
    messages: session.messages,
    input: session.input,
    setInput,
    isGenerating: session.isGenerating,
    onSend: handleSend,
    streamingStore,
  };
}

export default function ChatScreen() {
  const router = useRouter();
  const { agents, activeAgentId } = useAgents();
  const {
    activeId,
    conversations,
    touchConversation,
    setGeneratedTitle,
  } = useConversations();
  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeId,
  );
  const activeAgent = agents.find(
    (agent) => agent.id === activeConversation?.agentId,
  );
  const onUserMessage = useCallback(
    (prompt: string) => {
      if (activeId == null) return;
      const conversationId = activeId;
      touchConversation(conversationId, USE_MOCK ? prompt : undefined);
      if (USE_MOCK || !VORTEX_CONFIGURED) return;
      void generateConversationTitle(prompt, activeConversation?.agentId)
        .then((title) => setGeneratedTitle(conversationId, title))
        .catch((caught) =>
          console.error("Failed to generate conversation title", caught),
        );
    },
    [
      activeId,
      activeConversation?.agentId,
      setGeneratedTitle,
      touchConversation,
    ],
  );
  // Both sources are hook-based, so they are always called in the same order; only one is used.
  const mockChat = useMockChat({
    conversationId: activeId,
    agentId: activeConversation?.agentId,
    onUserMessage,
  });
  const vortexChat = useVortexChat({
    conversationId: activeId,
    agentId: activeConversation?.agentId,
    agentName: activeAgent?.name ?? "Vortex",
    isMainAgent: activeAgent?.is_main ?? true,
    enabled:
      !USE_MOCK &&
      activeAgentId != null &&
      activeConversation?.agentId === activeAgentId,
    onUserMessage,
  });
  const chat = USE_MOCK ? mockChat : vortexChat;
  const { isGenerating, streamingStore } = chat;
  const loadError = USE_MOCK ? null : vortexChat.error;
  const dateLabels = useMemo(
    () =>
      formatConversationDateLabels(
        chat.messages.map((message) => message.createdAt),
      ),
    [chat.messages],
  );

  const renderMessage = useCallback(
    ({ item, index }: { item: ChatMessage; index: number }) => {
      const dateLabel = dateLabels[index];

      return (
        <View>
          {dateLabel ? (
            <View className="mb-2 self-center">
              <Text className="text-[11px] font-medium text-muted-foreground">
                {dateLabel}
              </Text>
            </View>
          ) : null}
          {item.role === "user" ? (
            <Message from="user">{item.content}</Message>
          ) : (
            <Message
              from="assistant"
              isStreaming={isGenerating && item.content === ""}
            >
              {isGenerating && item.content === "" ? (
                <StreamingMessage store={streamingStore} />
              ) : (
                <MessageResponse>{item.content}</MessageResponse>
              )}
            </Message>
          )}
        </View>
      );
    },
    [dateLabels, isGenerating, streamingStore],
  );

  return (
    <>
      <ChatProvider value={chat}>
        <Conversation
          renderMessage={renderMessage}
          emptyState={loadError ? <ChatLoadError error={loadError} /> : undefined}
        >
          <ConversationScrollButton />
          <PromptInput>
            <PromptInputBody>
              <PromptInputAction
                onPress={() => router.navigate("/attachments")}
                accessibilityLabel="Add attachment"
              >
                <Icon icon={Plus} className="w-5 h-5 text-muted-foreground" />
              </PromptInputAction>
              <PromptInputTextarea />
              <PromptInputSubmit />
            </PromptInputBody>
          </PromptInput>
        </Conversation>
      </ChatProvider>
      <MainHeader agentId={activeConversation?.agentId ?? null} />
    </>
  );
}
