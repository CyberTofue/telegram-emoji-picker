import {
  DrawerContent,
  DrawerProvider,
  useDrawer,
} from "@/components/drawer-content";
import { DrawerLayout } from "@/components/drawer-layout";
import "@/global.css";
import { useSystemBackgroundColor } from "@/utils/use-system-background-color";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { ModelProvider } from "@/components/model-context";
import { ConversationsProvider } from "@/lib/conversations-store";
import { AgentsProvider } from "@/lib/agents-store";
import { NotificationResponseRouter } from "@/lib/notification-response-router";
import { NotificationPermissionBootstrap } from "@/lib/notification-permission-bootstrap";
import {
  DarkTheme,
  ThemeProvider as RNTheme,
} from "expo-router/react-navigation";
import { SafeAreaListener } from "react-native-safe-area-context";
import { Uniwind, useCSSVariable } from "uniwind";

const GLASS = isLiquidGlassAvailable();
const IS_ANDROID = process.env.EXPO_OS === "android";
const MODELS = [
  {
    id: "opus-4.6",
    label: "Opus 4.6",
    subtitle: "Most capable for ambitious work",
  },
  {
    id: "sonnet-4.6",
    label: "Sonnet 4.6",
    subtitle: "Most efficient for everyday tasks",
  },
  {
    id: "haiku-4.5",
    label: "Haiku 4.5",
    subtitle: "Fastest for quick answers",
  },
] as const;

const MORE_MODELS = [
  { id: "opus-4.5", label: "Opus 4.5" },
  { id: "opus-3", label: "Opus 3" },
  { id: "sonnet-4.5", label: "Sonnet 4.5" },
] as const;

const ALL_MODELS = [...MODELS, ...MORE_MODELS];

// The app is dark only. Sheets take their surface from `card`, so it is the same grey as buttons.
const BLACK_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: "#000000",
    card: "#2C2C2E",
    border: "rgba(255,255,255,0.08)",
  },
};

function ThemeProvider(props: { children: React.ReactNode }) {
  return (
    <RNTheme value={BLACK_THEME}>
      <SafeAreaListener onChange={({ insets }) => Uniwind.updateInsets(insets)}>
        {props.children}
      </SafeAreaListener>
    </RNTheme>
  );
}

export const unstable_settings = {
  anchor: "index",
};

export default function RootLayout() {
  return (
    <ThemeProvider>
      <KeyboardProvider>
        <ModelProvider models={ALL_MODELS}>
          <ConversationsProvider>
            <AgentsProvider>
              <DrawerProvider>
                <RootDrawer />
              </DrawerProvider>
            </AgentsProvider>
          </ConversationsProvider>
        </ModelProvider>
        {process.env.EXPO_OS !== "ios" && <StatusBar style="light" />}
      </KeyboardProvider>
    </ThemeProvider>
  );
}

function RootDrawer() {
  const router = useRouter();
  const { isOpen, openDrawer, closeDrawer } = useDrawer();

  useSystemBackgroundColor();

  return (
    <>
      <NotificationResponseRouter />
      <NotificationPermissionBootstrap />
      <DrawerLayout
        open={isOpen}
        onOpen={openDrawer}
        onClose={closeDrawer}
        drawerContent={
          <DrawerContent
            onNavigate={(path) => {
              closeDrawer();
              router.replace(path, { withAnchor: true });
            }}
          />
        }
      >
        <StackLayout />
      </DrawerLayout>
    </>
  );
}

function StackLayout() {
  const appForeground = useCSSVariable("--app-foreground") as string;
  const appBackground = useCSSVariable("--app-background") as string;

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: "#000000" },
        headerTransparent: GLASS,
        headerBackButtonDisplayMode: GLASS ? "minimal" : "default",
        headerTintColor: appForeground,
        headerShadowVisible: IS_ANDROID ? false : undefined,
        headerStyle: IS_ANDROID
          ? {
              backgroundColor: appBackground,
            }
          : undefined,
      }}
    >
      <Stack.Screen
        name="index"
        dangerouslySingular
        options={{
          title: "Vortex",
          headerShown: false,
          animation: "fade",
          animationDuration: 220,
          gestureEnabled: false,
        }}
      />

      <Stack.Screen
        name="chats"
        options={{
          title: "Chats",
          animation: "fade",
          animationDuration: 220,
          headerLargeTitleShadowVisible: false,
          gestureEnabled: false,
        }}
      />

      <Stack.Screen
        name="attachments"
        options={{
          title: "Add to chat",
          presentation: "formSheet",
          sheetAllowedDetents: [0.55],
          // following https://m3.material.io/components/bottom-sheets/specs
          sheetCornerRadius: 28,
          sheetGrabberVisible: true,
          headerTransparent: GLASS,
          headerLargeTitleShadowVisible: false,
          headerStyle: IS_ANDROID ? { backgroundColor: "#2C2C2E" } : undefined,
          contentStyle: { backgroundColor: "#2C2C2E" },
        }}
      />

      <Stack.Screen
        name="agent-screen"
        options={{
          title: "Agent screen",
          presentation: "formSheet",
          sheetAllowedDetents: [0.85],
          sheetCornerRadius: 28,
          sheetGrabberVisible: true,
          headerTransparent: GLASS,
          headerTitleAlign: "center",
          headerLargeTitleShadowVisible: false,
          headerStyle: IS_ANDROID ? { backgroundColor: "#2C2C2E" } : undefined,
          contentStyle: { backgroundColor: "#2C2C2E" },
        }}
      />

      <Stack.Screen
        name="model-picker"
        options={{
          title: "Model",
          headerShown: false,
          presentation: "formSheet",
          sheetAllowedDetents: "fitToContents",
          sheetCornerRadius: 28,
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: "#2C2C2E" },
        }}
      />

      <Stack.Screen
        name="(settings)"
        options={{
          presentation: IS_ANDROID ? undefined : "modal",
          headerShown: false,
        }}
      />
    </Stack>
  );
}
