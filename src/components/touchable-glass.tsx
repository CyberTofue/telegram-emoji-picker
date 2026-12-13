import { isLiquidGlassAvailable } from "expo-glass-effect";
import React from "react";
import { Pressable, type ViewProps } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { BlurViewRawBackdrop } from "./blur-raw";
import { AppleGlassView } from "./tw";

type GlassViewProps = React.ComponentProps<typeof AppleGlassView>;

type TouchableGlassProps = GlassViewProps & {
  onPress?: () => void;
  onPressIn?: () => void;
  onPressOut?: () => void;
  disabled?: boolean;
};

type ViewOnlyProps = ViewProps & { className?: string };

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function TouchableGlassNative({
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  ref,
  ...rest
}: TouchableGlassProps) {
  const tap = Gesture.Tap()
    .enabled(!disabled)
    .onBegin(() => {
      if (onPressIn) scheduleOnRN(onPressIn);
    })
    .onEnd((_e, success) => {
      if (success && onPress) scheduleOnRN(onPress);
    })
    .onFinalize(() => {
      if (onPressOut) scheduleOnRN(onPressOut);
    });

  return (
    <GestureDetector gesture={tap}>
      <AppleGlassView
        ref={ref}
        collapsable={false}
        isInteractive={!disabled}
        {...rest}
      />
    </GestureDetector>
  );
}

function TouchableGlassFallback({
  onPress,
  onPressIn,
  onPressOut,
  ref,
  disabled,
  children,
  style,
  className,
  ...rest
}: TouchableGlassProps) {
  // Pick only View-compatible props, stripping glass-specific ones
  const {
    fallbackTint,
    fallbackIntensity,
    glassEffectStyle,
    tintColor,
    isInteractive,
    colorScheme,
    animatedProps,
    ...viewProps
  } = rest as Record<string, unknown>;
  const safeViewProps = viewProps as ViewOnlyProps;

  const scale = useSharedValue(1);
  const pressedOpacity = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: disabled ? 0.5 : pressedOpacity.get(),
  }));

  return (
    <AnimatedPressable
      ref={ref as never}
      onPress={onPress}
      onPressIn={() => {
        scale.set(
          withSpring(0.94, {
            duration: 140,
            dampingRatio: 1,
            reduceMotion: ReduceMotion.System,
          }),
        );
        pressedOpacity.set(withTiming(0.84, { duration: 100 }));
        onPressIn?.();
      }}
      onPressOut={() => {
        scale.set(
          withSpring(1, {
            duration: 280,
            dampingRatio: 0.8,
            reduceMotion: ReduceMotion.System,
          }),
        );
        pressedOpacity.set(withTiming(1, { duration: 180 }));
        onPressOut?.();
      }}
      disabled={disabled}
      className={className}
      {...safeViewProps}
      style={[{ overflow: "hidden" }, style, animatedStyle]}
    >
      <BlurViewRawBackdrop />
      {children as React.ReactNode}
    </AnimatedPressable>
  );
}

export const TouchableGlass = isLiquidGlassAvailable()
  ? TouchableGlassNative
  : TouchableGlassFallback;
