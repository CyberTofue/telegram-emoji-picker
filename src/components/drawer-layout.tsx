/**
 * Simplified drawer layout forked from react-native-drawer-layout.
 * Only supports "back" type (drawer behind content), left-side, LTR.
 */

import * as Haptics from "expo-haptics";
import * as React from "react";
import {
  Keyboard,
  Pressable,
  useWindowDimensions,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  State as GestureState,
  GestureHandlerRootView as XGestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  interpolate,
  ReduceMotion,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import { withUniwind } from "uniwind";

const GestureHandlerRootView = withUniwind(XGestureHandlerRootView);

const APPROX_APP_BAR_HEIGHT = 56;
const DEFAULT_DRAWER_WIDTH = 360;
const SWIPE_EDGE_WIDTH = 32;
const SWIPE_MIN_OFFSET = 5;
const PROGRESS_EPSILON = 0.05;

function getDrawerWidth(layoutWidth: number, drawerWidth?: number): number {
  if (drawerWidth != null) return drawerWidth;
  return layoutWidth - APPROX_APP_BAR_HEIGHT <= DEFAULT_DRAWER_WIDTH
    ? layoutWidth - APPROX_APP_BAR_HEIGHT
    : DEFAULT_DRAWER_WIDTH;
}

function minmax(value: number, start: number, end: number) {
  "worklet";
  return Math.min(Math.max(value, start), end);
}

/** Apple-style progressive resistance past a boundary. */
function rubberband(overshoot: number, dimension = 72, constant = 0.45) {
  "worklet";
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/** Apple exponential-decay momentum projection (Designing Fluid Interfaces). */
function projectVelocity(velocity: number, decelerationRate = 0.992) {
  "worklet";
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

type DrawerLayoutProps = {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  drawerContent: React.ReactNode;
  drawerWidth?: number;
  swipeEnabled?: boolean;
  children: React.ReactNode;
};

export function DrawerLayout({
  open,
  onOpen,
  onClose,
  drawerContent,
  drawerWidth: drawerWidthProp,
  swipeEnabled = true,
  children,
}: DrawerLayoutProps) {
  const { width: layoutWidth } = useWindowDimensions();
  const drawerWidth = getDrawerWidth(layoutWidth, drawerWidthProp);

  const touchStartX = useSharedValue(0);
  const touchX = useSharedValue(0);
  const translationX = useSharedValue(open ? 0 : -drawerWidth);
  const gestureState = useSharedValue<GestureState>(GestureState.UNDETERMINED);
  const startX = useSharedValue(0);
  // Track the target `open` state on the UI thread so gesture-driven updates
  // don't re-trigger the spring without release velocity.
  const openValue = useSharedValue(open);

  const notifyOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) onOpen();
      else onClose();
    },
    [onClose, onOpen],
  );

  const animateDrawer = React.useCallback(
    (isOpen: boolean, velocity?: number) => {
      "worklet";
      const target = isOpen ? 0 : -drawerWidth;
      openValue.set(isOpen);
      touchStartX.set(0);
      touchX.set(0);
      translationX.set(
        withSpring(target, {
          velocity,
          duration: 360,
          dampingRatio: 1,
          reduceMotion: ReduceMotion.System,
        }),
      );
    },
    [drawerWidth, openValue, touchStartX, touchX, translationX],
  );

  const toggleDrawer = React.useCallback(
    (isOpen: boolean, velocity?: number) => {
      "worklet";
      animateDrawer(isOpen, velocity);
      runOnJS(notifyOpenChange)(isOpen);
    },
    [animateDrawer, notifyOpenChange],
  );

  // Sync programmatic `open` prop changes without clobbering gesture velocity.
  const prevDrawerWidthRef = React.useRef(drawerWidth);
  React.useEffect(() => {
    const widthChanged = prevDrawerWidthRef.current !== drawerWidth;
    prevDrawerWidthRef.current = drawerWidth;
    if (openValue.get() !== open) {
      animateDrawer(open);
    } else if (widthChanged && !open) {
      translationX.set(-drawerWidth);
    }
    if (open) {
      Keyboard.dismiss();
    }
  }, [animateDrawer, drawerWidth, open, openValue, translationX]);

  const onGestureBegin = React.useCallback(() => {
    Keyboard.dismiss();
  }, []);

  const onGestureFinish = React.useCallback((nextOpen: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (nextOpen) {
      Keyboard.dismiss();
    }
  }, []);

  const pan = React.useMemo(() => {
    const gesture = Gesture.Pan()
      .onBegin((event) => {
        "worklet";
        startX.set(translationX.get());
        gestureState.set(event.state);
        touchStartX.set(event.x);
      })
      .onStart(() => {
        "worklet";
        runOnJS(onGestureBegin)();
      })
      .onChange((event) => {
        "worklet";
        touchX.set(event.x);
        const raw = startX.get() + event.translationX;
        if (raw > 0) {
          translationX.set(rubberband(raw));
        } else if (raw < -drawerWidth) {
          translationX.set(-drawerWidth + rubberband(raw + drawerWidth));
        } else {
          translationX.set(raw);
        }
        gestureState.set(event.state);
      })
      .onEnd((event) => {
        "worklet";
        gestureState.set(event.state);

        const currentX = translationX.get();
        const movedEnough = Math.abs(event.translationX) > SWIPE_MIN_OFFSET;
        const nextOpen = movedEnough
          ? currentX + projectVelocity(event.velocityX) > -drawerWidth / 2
          : openValue.get();

        toggleDrawer(nextOpen, event.velocityX);
        runOnJS(onGestureFinish)(nextOpen);
      })
      .activeOffsetX([-SWIPE_MIN_OFFSET, SWIPE_MIN_OFFSET])
      .failOffsetY([-SWIPE_MIN_OFFSET, SWIPE_MIN_OFFSET])
      .enabled(swipeEnabled);

    // When closed, only activate from the left edge.
    // When open, activate from anywhere.
    if (!open) {
      gesture.hitSlop({ left: 0, width: SWIPE_EDGE_WIDTH });
    }

    return gesture;
  }, [
    drawerWidth,
    gestureState,
    onGestureBegin,
    onGestureFinish,
    open,
    openValue,
    startX,
    swipeEnabled,
    toggleDrawer,
    touchStartX,
    touchX,
    translationX,
  ]);

  const progress = useDerivedValue(() =>
    drawerWidth === 0
      ? 0
      : minmax(
          interpolate(translationX.get(), [-drawerWidth, 0], [0, 1]),
          0,
          1,
        ),
  );

  const CORNERS = process.env.EXPO_OS === "ios" ? 53 : undefined;
  const contentAnimatedStyle = useAnimatedStyle(() => {
    const x = translationX.get();
    return {
      zIndex: x <= -drawerWidth ? 0 : 2,
      transform: [{ translateX: x + drawerWidth }],
    };
  }, [drawerWidth, translationX]);

  const drawerAnimatedStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      // Force commit to shadow tree for pressables
      zIndex: p <= 0 ? -1 : 0,
      transform: [{ scale: interpolate(p, [0, 1], [0.94, 1]) }],
    };
  }, [progress]);

  return (
    <GestureHandlerRootView className="flex-1">
      <GestureDetector gesture={pan}>
        <Animated.View className="flex-1 overflow-hidden">
          <Animated.View
            className="flex-1 overflow-hidden border-continuous"
            style={[
              {
                borderRadius: CORNERS,
                boxShadow: "0px 0px 16px rgba(0, 0, 0, 0.2)",
              },
              contentAnimatedStyle,
            ]}
          >
            <View aria-hidden={open} className="flex-1 overflow-hidden">
              {children}
            </View>
            <Overlay progress={progress} onPress={() => toggleDrawer(false)} />
          </Animated.View>
          <Animated.View
            aria-hidden={!open}
            className="absolute top-0 bottom-0 max-w-full"
            style={[
              { width: drawerWidth, transformOrigin: "left top" },
              drawerAnimatedStyle,
            ]}
          >
            {drawerContent}
            <DrawerDim progress={progress} />
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

function Overlay({
  progress,
  onPress,
}: {
  progress: SharedValue<number>;
  onPress: () => void;
}) {
  const animatedStyle = useAnimatedStyle(
    () => ({
      opacity: progress.get(),
    }),
    [progress],
  );

  const animatedProps = useAnimatedProps(() => {
    const active = progress.get() > PROGRESS_EPSILON;
    return {
      pointerEvents: active ? "auto" : "none",
      "aria-hidden": !active,
    } as const;
  }, [progress]);

  return (
    <Animated.View
      style={animatedStyle}
      className="absolute inset-0 bg-card/80"
      animatedProps={animatedProps}
    >
      <Pressable
        onPress={onPress}
        className="flex flex-1 pointer-events-auto"
        role="button"
        aria-label="Close drawer"
        accessible
      />
    </Animated.View>
  );
}

function DrawerDim({
  progress,
}: {
  progress: SharedValue<number>;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    // Counter-scale to fill the full area when parent is scaled down
    const parentScale = interpolate(progress.get(), [0, 1], [0.94, 1]);
    const counterScale = 1 / parentScale;
    return {
      opacity: interpolate(progress.get(), [0, 1], [0.45, 0]),
      transform: [{ scale: counterScale }],
    };
  }, [progress]);

  return (
    <Animated.View
      className="pointer-events-none bg-black absolute inset-0"
      style={[{ transformOrigin: "left top" }, animatedStyle]}
    />
  );
}
