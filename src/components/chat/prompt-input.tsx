import { SymbolImage } from "@/components/symbol-image";
import {
  GlassContainer,
  GlassView,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeOutUp,
  interpolate,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
  ZoomIn,
  ZoomOut,
} from "react-native-reanimated";

import { cn } from "@/utils/tailwind";
import { BlurView } from "expo-blur";
import { useChatContext } from "./chat-context";
import { useConversationContext } from "./conversation";

const AnimatedGlassContainer = Animated.createAnimatedComponent(GlassContainer);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);
const COMPOSER_DURATION = 220;
const COMPOSER_LAYOUT = LinearTransition.duration(COMPOSER_DURATION).easing(
  Easing.inOut(Easing.cubic),
);

/**
 * Root container for the message composer. Positions itself at the bottom of
 * the `<Conversation />` using the shared conversation context. Children are
 * laid out in a horizontal row inside a glass container.
 */
export function PromptInput({ children }: { children: ReactNode }) {
  const {
    promptInputStyle,
    keyboardProgress,
    onPromptInputLayout,
  } = useConversationContext();
  const { error } = useChatContext();
  const widthStyle = useAnimatedStyle(() => {
    const horizontalInset = interpolate(
      keyboardProgress.get(),
      [0, 1],
      [36, 0],
    );
    return {
      left: horizontalInset,
      right: horizontalInset,
    };
  });

  return (
    <Animated.View
      onLayout={onPromptInputLayout}
      style={[
        { position: "absolute", left: 0, right: 0 },
        widthStyle,
        promptInputStyle,
      ]}
    >
      {error ? <PromptInputError message={error.message} /> : null}
      <AnimatedGlassContainer
        layout={COMPOSER_LAYOUT}
        style={{
          flex: 1,
          flexDirection: "row",
          padding: 12,
          gap: 10,
          alignItems: "flex-end",
        }}
        spacing={8}
      >
        {children}
      </AnimatedGlassContainer>
    </Animated.View>
  );
}

function PromptInputError({ message }: { message?: string }) {
  return (
    <Animated.View
      entering={FadeInDown.springify().damping(28).stiffness(320)}
      exiting={FadeOutUp.duration(150)}
      className="px-3 pb-2"
    >
      <View className="flex-row items-center gap-2 rounded-xl bg-card px-3 py-2.5 border-continuous">
        <View
          className="w-2 h-2 rounded-full"
          style={{ backgroundColor: "#EF4444" }}
        />
        <Text
          className="flex-1 text-xs font-medium text-muted-foreground"
          numberOfLines={2}
        >
          {message || "Something went wrong"}
        </Text>
      </View>
    </Animated.View>
  );
}

/**
 * A circular glass button for actions (e.g. attachments, camera).
 */
type PromptInputActionProps = {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
};

export function PromptInputAction({
  children,
  onPress,
  accessibilityLabel,
}: PromptInputActionProps) {
  const [pressed, setPressed] = useState(false);
  const icon =
    isValidElement<{ className?: string }>(children) &&
    typeof children.props.className === "string"
      ? cloneElement(children, {
          className: cn(
            children.props.className,
            pressed && "text-white",
          ),
        })
      : children;

  return (
    <Pressable
      hitSlop={4}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className="h-10 w-10 items-center justify-center rounded-full bg-transparent active:bg-transparent"
    >
      {icon}
    </Pressable>
  );
}

/**
 * Glass-wrapped container for the textarea and submit button.
 */
export function PromptInputBody({ children }: { children: ReactNode }) {
  const [isMultiline, setIsMultiline] = useState(false);
  const [singleLineHeight, setSingleLineHeight] = useState<number | null>(null);
  const modeProgress = useSharedValue(0);
  useEffect(() => {
    modeProgress.set(
      withTiming(isMultiline ? 1 : 0, {
        duration: COMPOSER_DURATION,
        easing: Easing.inOut(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [isMultiline, modeProgress]);
  const onContentHeightChange = useCallback(
    (height: number, hasText: boolean, hasLineBreak: boolean) => {
      if (!hasText) {
        if (!isMultiline && singleLineHeight === null && height > 0) {
          setSingleLineHeight(height);
        }
      } else if (
        hasLineBreak ||
        (singleLineHeight !== null && height > singleLineHeight + 8)
      ) {
        setIsMultiline(true);
      } else if (singleLineHeight === null) {
        setSingleLineHeight(height);
      }
    },
    [isMultiline, singleLineHeight],
  );
  const onActivateMultiline = useCallback(() => {
    setIsMultiline(true);
  }, []);
  const onActivateSingleLine = useCallback(() => {
    setIsMultiline(false);
  }, []);
  let action: ReactNode = null;
  let textarea: ReactNode = null;
  let submit: ReactNode = null;

  Children.forEach(children, (child) => {
    if (isValidElement(child) && child.type === PromptInputAction) {
      action = child;
    } else if (isValidElement(child) && child.type === PromptInputTextarea) {
      textarea = cloneElement(
        child as ReactElement<PromptInputTextareaProps>,
        {
          onActivateMultiline,
          onActivateSingleLine,
          onContentHeightChange,
          isMultiline,
          modeProgress,
        },
      );
    } else if (isValidElement(child) && child.type === PromptInputSubmit) {
      submit = child;
    }
  });

  const content = (
    <Animated.View layout={COMPOSER_LAYOUT} className="relative flex-1">
      {textarea}
      <View
        pointerEvents="box-none"
        className="absolute bottom-0 left-0 right-0 flex-row items-center justify-between"
      >
        {action}
        {submit}
      </View>
    </Animated.View>
  );

  if (isLiquidGlassAvailable()) {
    return (
      <GlassView
        isInteractive
        glassEffectStyle="regular"
        className="border-continuous"
        style={{
          flex: 1,
          borderRadius: 22,
        }}
      >
        {content}
      </GlassView>
    );
  }

  return (
    <BlurView
      tint="systemChromeMaterial"
      className="border-continuous"
      style={{
        flex: 1,
        overflow: "hidden",
        borderRadius: 22,
      }}
    >
      {content}
    </BlurView>
  );
}

type PromptInputTextareaProps = {
  placeholder?: string;
  maxLength?: number;
  onContentHeightChange?: (
    height: number,
    hasText: boolean,
    hasLineBreak: boolean,
  ) => void;
  onActivateMultiline?: () => void;
  onActivateSingleLine?: () => void;
  isMultiline?: boolean;
  modeProgress?: SharedValue<number>;
};

/**
 * Auto-growing text input for composing messages. Reads/writes the current
 * input value from `ChatContext`.
 */
export function PromptInputTextarea({
  placeholder = "Message",
  maxLength = 1000,
  onActivateMultiline,
  onActivateSingleLine,
  onContentHeightChange,
  isMultiline = false,
  modeProgress,
}: PromptInputTextareaProps) {
  const { input, setInput } = useChatContext();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const fallbackProgress = useSharedValue(0);
  const composerProgress = modeProgress ?? fallbackProgress;
  const placeholderOpacity = useSharedValue(input.length === 0 ? 1 : 0);

  const animatedInputStyle = useAnimatedStyle(() => {
    const progress = composerProgress.get();
    return {
      paddingLeft: interpolate(progress, [0, 1], [40, 12]),
      paddingRight: interpolate(progress, [0, 1], [48, 12]),
      paddingTop: 12,
      paddingBottom: interpolate(progress, [0, 1], [12, 48]),
    };
  });
  const animatedPlaceholderStyle = useAnimatedStyle(() => ({
    left: interpolate(composerProgress.get(), [0, 1], [40, 12]),
    opacity: placeholderOpacity.get(),
  }));

  useEffect(() => {
    placeholderOpacity.set(
      withTiming(input.length === 0 ? 1 : 0, {
        duration: 160,
        easing: Easing.inOut(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [input.length, placeholderOpacity]);

  useEffect(() => {
    if (input === "") {
      inputRef.current?.clear();
      onActivateSingleLine?.();
    }
  }, [input, onActivateSingleLine]);

  return (
    <ScrollView
      className="w-full"
      style={{ maxHeight: 140, flexGrow: 0 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      nestedScrollEnabled
    >
      <View className="relative w-full">
        <AnimatedTextInput
          ref={inputRef}
          nativeID="composer"
          cursorColorClassName="accent-foreground"
          selectionColorClassName="accent-foreground"
          placeholderTextColorClassName="accent-muted-foreground"
          style={[{ fontSize: 16 }, animatedInputStyle]}
          className="w-full font-medium text-foreground"
          value={input}
          onChangeText={(nextInput) => {
            setInput(nextInput);
            if (nextInput.includes("\n")) onActivateMultiline?.();
          }}
          scrollEnabled={false}
          submitBehavior={!isMultiline && !input ? "submit" : "newline"}
          onSubmitEditing={() => {
            if (!isMultiline) onActivateMultiline?.();
          }}
          onKeyPress={(event) => {
            if (event.nativeEvent.key === "Backspace" && isMultiline && !input) {
              onActivateSingleLine?.();
            }
          }}
          onContentSizeChange={(event) =>
            onContentHeightChange?.(
              event.nativeEvent.contentSize.height,
              input.length > 0,
              input.includes("\n"),
            )
          }
          placeholder=""
          multiline
          maxLength={maxLength}
        />
        <Animated.Text
          pointerEvents="none"
          style={[{ fontSize: 16 }, animatedPlaceholderStyle]}
          className="absolute top-3 text-muted-foreground"
        >
          {placeholder}
        </Animated.Text>
      </View>
    </ScrollView>
  );
}

/**
 * Submit button that sends the current input. Shows a spinner while the model
 * is generating. Reads state from `ChatContext`.
 */
export function PromptInputSubmit() {
  const { input, isGenerating, onSend } = useChatContext();
  const disabled = !input.trim() || isGenerating;
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <AnimatedPressable
      onPressIn={() => {
        if (disabled) return;
        scale.set(
          withSpring(0.88, {
            duration: 140,
            dampingRatio: 1,
            reduceMotion: ReduceMotion.System,
          }),
        );
      }}
      onPressOut={() => {
        scale.set(
          withSpring(1, {
            duration: 280,
            dampingRatio: 0.8,
            reduceMotion: ReduceMotion.System,
          }),
        );
      }}
      style={[
        {
          width: 34,
          height: 34,
          borderRadius: 17,
          borderCurve: "continuous",
          justifyContent: "center",
          alignItems: "center",
          margin: 5,
        },
        animatedStyle,
      ]}
      className={cn(
        disabled ? "bg-secondary" : "bg-foreground active:opacity-80",
      )}
      onPress={onSend}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="Send message"
    >
      {isGenerating ? (
        <Animated.View
          key="generating"
          entering={ZoomIn.springify().damping(24).stiffness(340)}
          exiting={ZoomOut.duration(120)}
        >
          <ActivityIndicator size="small" colorClassName="accent-foreground" />
        </Animated.View>
      ) : (
        <Animated.View
          key="send"
          entering={ZoomIn.springify().damping(24).stiffness(340)}
          exiting={ZoomOut.duration(120)}
        >
          <SymbolImage
            name="arrow.up"
            size={16}
            sfEffect="scale/up"
            className={cn(
              "font-semibold",
              disabled ? "text-muted-foreground" : "text-background",
            )}
          />
        </Animated.View>
      )}
    </AnimatedPressable>
  );
}
