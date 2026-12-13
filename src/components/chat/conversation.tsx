import { SymbolImage } from "@/components/symbol-image";
import type { LegendListRef } from "@legendapp/list";
import { AnimatedLegendList } from "@legendapp/list/reanimated";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { LayoutChangeEvent, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useKeyboardHandler } from "react-native-keyboard-controller";
import Animated, {
  FadeInDown,
  ReduceMotion,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
  type AnimatedStyle as ReanimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NAME_PILL_BOTTOM_OFFSET } from "../main-header";
import { TouchableGlass } from "../touchable-glass";
import { KeyboardGestureArea } from "../tw";
import { useChatContext } from "./chat-context";
import type { ChatMessage } from "./types";

const MESSAGE_DATE_GAP = 8;
const MESSAGE_LIST_PADDING_TOP = 16;

type AnimatedStyle = StyleProp<ReanimatedStyle<ViewStyle>>;

type ConversationContextValue = {
  scrollToBottom: () => void;
  /** Animated style that positions the prompt input above the keyboard. */
  promptInputStyle: AnimatedStyle;
  /** Progress from 0 (keyboard closed) to 1 (fully open). */
  keyboardProgress: SharedValue<number>;
  /** Prompt input reports its measured height through this callback. */
  onPromptInputLayout: (e: LayoutChangeEvent) => void;
  /** Animated style for the scroll-to-bottom button. */
  scrollButtonStyle: AnimatedStyle;
};

const ConversationCtx = createContext<ConversationContextValue | null>(null);

export function useConversationContext() {
  const ctx = use(ConversationCtx);
  if (!ctx)
    throw new Error(
      "useConversationContext must be used within <Conversation>",
    );
  return ctx;
}

export function Conversation({
  renderMessage,
  emptyState,
  children,
}: {
  /** Render callback for each message – passed to the underlying list. */
  renderMessage: (info: { item: ChatMessage; index: number }) => ReactElement;
  /** Element shown when the message list is empty. */
  emptyState?: ReactElement;
  /** Compound children: <ConversationScrollButton />, <PromptInput />, etc. */
  children?: ReactNode;
}) {
  const { messages } = useChatContext();
  const listRef = useRef<LegendListRef>(null);
  const insets = useSafeAreaInsets();

  // -- Keyboard tracking --------------------------------------------------

  const scrollToBottomRef = useRef<() => void>(() => {});
  const triggerScrollToBottom = useCallback(() => {
    scrollToBottomRef.current();
  }, []);

  const keyboardHeight = useSharedValue(0);
  const keyboardProgress = useSharedValue(0);
  // Separate value for contentInset that freezes during interactive dismiss
  // to prevent the scroll view from snapping when the user is overscrolled.
  const keyboardHeightForInset = useSharedValue(0);
  // Tracks whether the current keyboard transition originated from an
  // interactive dismiss gesture (vs a programmatic tap-to-open).
  const wasInteractive = useSharedValue(false);
  useKeyboardHandler(
    {
      onStart: (e) => {
        "worklet";
        if (e.height > 0 && !wasInteractive.get()) {
          wasInteractive.set(false);
        }
      },
      onMove: (e) => {
        "worklet";
        keyboardHeight.set(e.height);
        keyboardProgress.set(e.progress);
        keyboardHeightForInset.set(e.height);
      },
      onInteractive: (e) => {
        "worklet";
        // Only update prompt input position, not contentInset.
        // Changing contentInset during an active gesture causes a jump
        // when the user has overscrolled past the bottom.
        keyboardHeight.set(e.height);
        keyboardProgress.set(e.progress);
        wasInteractive.set(true);
      },
      onEnd: (e) => {
        "worklet";
        const shouldScroll = e.height > 0 && !wasInteractive.get();
        keyboardHeight.set(e.height);
        keyboardProgress.set(e.progress);
        keyboardHeightForInset.set(
          withSpring(e.height, {
            duration: 300,
            dampingRatio: 1,
            reduceMotion: ReduceMotion.System,
          }),
        );
        wasInteractive.set(false);
        if (shouldScroll) {
          runOnJS(triggerScrollToBottom)();
        }
      },
    },
    [
      keyboardHeight,
      keyboardProgress,
      keyboardHeightForInset,
      triggerScrollToBottom,
      wasInteractive,
    ],
  );

  // -- Layout bookkeeping --------------------------------------------------

  const [composerOffsetHeight, setComposerOffsetHeight] = useState(68);
  const composerHeight = useSharedValue(68);
  const scrollViewHeight = useSharedValue(0);
  const totalContentHeight = useSharedValue(0);
  const messagesOnlyHeight = useSharedValue(0);

  // -- Auto-scroll ---------------------------------------------------------

  const scrollY = useSharedValue(0);
  const lastContentHeight = useSharedValue(0);
  const SCROLL_THRESHOLD = 50;
  // The header is a transparent overlay, so the list reserves room for it.
  const topPadding =
    insets.top +
    NAME_PILL_BOTTOM_OFFSET +
    MESSAGE_DATE_GAP -
    MESSAGE_LIST_PADDING_TOP;

  const bottomInset = useDerivedValue(() => {
    const keyboard = Math.abs(keyboardHeight.get());
    return composerHeight.get() + Math.max(insets.bottom, keyboard);
  });

  const currentFooterHeight = useDerivedValue(() => {
    const scrollHeight = scrollViewHeight.get();
    if (scrollHeight <= 0) return 0;

    const keyboard = Math.abs(keyboardHeight.get());
    const bottom = composerHeight.get() + Math.max(insets.bottom, keyboard);
    const blankSpace = scrollHeight - messagesOnlyHeight.get() - bottom;
    return Math.max(0, blankSpace - topPadding);
  });

  const isAtBottom = useDerivedValue(() => {
    const maxScrollY =
      totalContentHeight.get() - scrollViewHeight.get() + bottomInset.get();
    if (maxScrollY <= 0) return true;
    return maxScrollY - scrollY.get() <= SCROLL_THRESHOLD;
  });

  const shouldShowScrollButton = useDerivedValue(() => {
    const maxScrollY =
      totalContentHeight.get() - scrollViewHeight.get() + bottomInset.get();
    if (maxScrollY <= 50) return false;
    return !isAtBottom.get();
  });

  // -- Callbacks -----------------------------------------------------------

  const onScrollViewLayout = useCallback(
    (e: LayoutChangeEvent) => {
      scrollViewHeight.set(e.nativeEvent.layout.height);
    },
    [scrollViewHeight],
  );

  const onScroll = useCallback(
    (event: { nativeEvent: { contentOffset: { y: number } } }) => {
      scrollY.set(event.nativeEvent.contentOffset.y);
    },
    [scrollY],
  );

  const onContentSizeChange = useCallback(
    (_width: number, height: number) => {
      const wasAtBottom = isAtBottom.get();
      const heightIncreased = height > lastContentHeight.get();

      totalContentHeight.set(height);
      lastContentHeight.set(height);
      // Derive message-only height by subtracting the last known footer height.
      // This is stable: when the footer resizes, totalContent changes but
      // messagesOnly stays the same, breaking the feedback loop.
      messagesOnlyHeight.set(height - currentFooterHeight.get());

      if (wasAtBottom && heightIncreased && listRef.current) {
        const viewOffset = -bottomInset.get();
        requestAnimationFrame(() => {
          listRef.current?.scrollToEnd({
            animated: true,
            viewOffset,
          });
        });
      }
    },
    [
      bottomInset,
      currentFooterHeight,
      isAtBottom,
      lastContentHeight,
      messagesOnlyHeight,
      totalContentHeight,
    ],
  );

  const scrollToBottom = useCallback(() => {
    listRef.current?.scrollToEnd({
      animated: true,
      viewOffset: -bottomInset.get(),
    });
  }, [bottomInset]);

  useEffect(() => {
    scrollToBottomRef.current = scrollToBottom;
  }, [scrollToBottom]);

  // -- Animated styles -----------------------------------------------------

  const footerSpacerStyle = useAnimatedStyle(() => ({
    height: currentFooterHeight.get(),
  }));

  const promptInputStyle = useAnimatedStyle(() => ({
    bottom: Math.max(insets.bottom, Math.abs(keyboardHeight.get())),
  }));

  const scrollButtonStyle = useAnimatedStyle(() => {
    const visible = shouldShowScrollButton.get();
    return {
      opacity: withTiming(visible ? 1 : 0, { duration: 180 }),
      transform: [
        {
          translateY: withSpring(visible ? 0 : 12, {
            duration: 300,
            dampingRatio: 0.9,
            reduceMotion: ReduceMotion.System,
          }),
        },
        {
          scale: withSpring(visible ? 1 : 0.8, {
            duration: 300,
            dampingRatio: 0.9,
            reduceMotion: ReduceMotion.System,
          }),
        },
      ],
      bottom:
        composerHeight.get() +
        Math.max(insets.bottom, Math.abs(keyboardHeight.get())) +
        12,
    };
  });

  const listAnimatedProps = useAnimatedProps(() => {
    const keyboard = Math.abs(keyboardHeightForInset.get());
    const bottom = composerHeight.get() + Math.max(insets.bottom, keyboard);
    return {
      contentInset: { top: topPadding, left: 0, right: 0, bottom },
      scrollIndicatorInsets: { top: 0, left: 0, right: 0, bottom },
    };
  });

  const onPromptInputLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      composerHeight.set(h);
      setComposerOffsetHeight(h);
    },
    [composerHeight],
  );

  // -- Context value -------------------------------------------------------

  const contextValue: ConversationContextValue = {
    scrollToBottom,
    promptInputStyle,
    keyboardProgress,
    onPromptInputLayout,
    scrollButtonStyle,
  };

  // -- Render --------------------------------------------------------------

  return (
    <ConversationCtx value={contextValue}>
      <View className="flex-1 bg-background">
        <KeyboardGestureArea
          interpolator="ios"
          showOnSwipeUp
          offset={composerOffsetHeight}
          className="flex-1"
        >
          <AnimatedLegendList
            ref={listRef}
            data={messages}
            renderItem={renderMessage as any}
            keyExtractor={(item) => (item as ChatMessage).id}
            contentContainerStyle={{
              padding: 16,
              paddingTop: MESSAGE_LIST_PADDING_TOP,
              // transparent header spacing.
              paddingBottom: 8,
            }}
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}
            automaticallyAdjustsScrollIndicatorInsets={false}
            maintainVisibleContentPosition
            estimatedItemSize={80}
            animatedProps={listAnimatedProps as any}
            onLayout={onScrollViewLayout}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onContentSizeChange={onContentSizeChange}
            ListFooterComponent={
              <Animated.View style={footerSpacerStyle}>
                {!messages.length && emptyState}
              </Animated.View>
            }
          />
        </KeyboardGestureArea>

        {children}
      </View>
    </ConversationCtx>
  );
}

export function ConversationScrollButton() {
  const { scrollToBottom, scrollButtonStyle } = useConversationContext();

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[{ position: "absolute", right: 16 }, scrollButtonStyle]}
    >
      <TouchableGlass
        onPress={scrollToBottom}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Scroll to bottom"
        className="w-10 h-10 rounded-full justify-center items-center"
      >
        <SymbolImage
          name="chevron.down"
          size={16}
          className="text-muted-foreground"
        />
      </TouchableGlass>
    </Animated.View>
  );
}

export function ConversationEmptyState({
  title = "Ready",
  description,
  icon = "bubble.left.and.bubble.right",
}: {
  title?: string;
  description?: string;
  icon?: string;
}) {
  return (
    <Animated.View
      entering={FadeInDown.springify().damping(28).stiffness(280)}
      className="flex-1 justify-center items-center gap-2"
    >
      <SymbolImage
        name={icon}
        size={48}
        className="text-muted-foreground"
      />
      <Text className="text-xl font-semibold text-foreground">{title}</Text>
      {description && (
        <Text className="text-sm font-medium text-muted-foreground">{description}</Text>
      )}
    </Animated.View>
  );
}
