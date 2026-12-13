import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { AppState, Platform } from "react-native";
import { logVortexDiagnostic } from "./vortex-diagnostics";

const ENABLED_KEY = "vortex.notifications.agent-replies.v1";
const PERMISSION_REQUESTED_KEY =
  "vortex.notifications.agent-replies.permission-requested.v1";
export const WEB_NOTIFICATION_OPEN_EVENT = "vortex:notification-open";

function debugNotifications(message: string, details?: Record<string, unknown>) {
  logVortexDiagnostic("notifications", message, details);
}

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => {
      const shouldPresent = AppState.currentState !== "active";
      return {
        shouldShowBanner: shouldPresent,
        shouldShowList: shouldPresent,
        shouldPlaySound: false,
        shouldSetBadge: false,
      };
    },
  });
}

function appIsInBackground() {
  if (Platform.OS === "web") {
    return (
      typeof document !== "undefined" &&
      (document.visibilityState === "hidden" || !document.hasFocus())
    );
  }
  return (
    AppState.currentState === "background" ||
    AppState.currentState === "inactive"
  );
}

export async function getAgentReplyNotificationsEnabled() {
  return (await AsyncStorage.getItem(ENABLED_KEY)) === "true";
}

export async function requestAgentReplyNotificationsOnAppEnter() {
  if (Platform.OS === "web") {
    debugNotifications("Permission prompt deferred to Settings on web.");
    return;
  }

  const savedPreference = await AsyncStorage.getItem(ENABLED_KEY);
  if (savedPreference != null) {
    debugNotifications("Existing notification preference found.", {
      enabled: savedPreference === "true",
    });
    return;
  }

  const current = await Notifications.getPermissionsAsync();
  debugNotifications("Read native notification permission.", {
    granted: current.granted,
    canAskAgain: current.canAskAgain,
    status: current.status,
  });
  if (current.granted) {
    await AsyncStorage.setItem(ENABLED_KEY, "true");
    debugNotifications("Notifications enabled from existing system permission.");
    return;
  }

  if ((await AsyncStorage.getItem(PERMISSION_REQUESTED_KEY)) === "true") {
    await AsyncStorage.setItem(ENABLED_KEY, "false");
    debugNotifications("Permission was already requested; not prompting again.");
    return;
  }

  if (!current.canAskAgain) {
    await AsyncStorage.setItem(PERMISSION_REQUESTED_KEY, "true");
    await AsyncStorage.setItem(ENABLED_KEY, "false");
    debugNotifications("System permission cannot be requested again.");
    return;
  }

  const permission = await Notifications.requestPermissionsAsync();
  await AsyncStorage.setItem(PERMISSION_REQUESTED_KEY, "true");
  await AsyncStorage.setItem(ENABLED_KEY, permission.granted ? "true" : "false");
  debugNotifications("App-entry permission request completed.", {
    granted: permission.granted,
    status: permission.status,
  });
}

export async function setAgentReplyNotificationsEnabled(enabled: boolean) {
  if (!enabled) {
    await AsyncStorage.setItem(ENABLED_KEY, "false");
    return;
  }

  if (Platform.OS === "web") {
    if (typeof globalThis.Notification === "undefined") {
      throw new Error("Browser notifications are not supported here.");
    }
    const permission =
      globalThis.Notification.permission === "granted"
        ? "granted"
        : await globalThis.Notification.requestPermission();
    if (permission !== "granted") {
      throw new Error("Allow browser notifications to enable agent alerts.");
    }
  } else {
    const current = await Notifications.getPermissionsAsync();
    const permission = current.granted
      ? current
      : await Notifications.requestPermissionsAsync();
    if (!permission.granted) {
      throw new Error("Allow notifications in system settings to enable agent alerts.");
    }
  }

  await AsyncStorage.setItem(ENABLED_KEY, "true");
}

export async function showAgentReplyNotification({
  title,
  body,
  data,
}: {
  title: string;
  body: string;
  data: Record<string, string | number>;
}) {
  if (!(await getAgentReplyNotificationsEnabled())) {
    debugNotifications("Reply notification skipped because setting is off.", {
      notificationId: data.notificationId ?? data.runId,
    });
    return;
  }

  if (!appIsInBackground()) {
    const webDocumentAvailable =
      Platform.OS === "web" && typeof document !== "undefined";
    debugNotifications("Reply notification skipped because the app is active.", {
      appState: webDocumentAvailable
        ? document.visibilityState
        : Platform.OS === "web"
          ? "unknown"
          : AppState.currentState,
      appFocused: webDocumentAvailable ? document.hasFocus() : undefined,
      notificationId: data.notificationId ?? data.runId,
    });
    return;
  }

  if (Platform.OS === "web") {
    if (
      typeof globalThis.Notification === "undefined" ||
      globalThis.Notification.permission !== "granted"
    ) {
      debugNotifications("Browser notification skipped because permission is unavailable.", {
        supported: typeof globalThis.Notification !== "undefined",
        permission: globalThis.Notification?.permission,
      });
      return;
    }
    const notification = new globalThis.Notification(title, {
      body,
      tag: `vortex-${data.notificationId ?? data.runId ?? Date.now()}`,
      data,
    });
    notification.onclick = () => {
      window.focus();
      window.dispatchEvent(
        new CustomEvent(WEB_NOTIFICATION_OPEN_EVENT, { detail: data }),
      );
      notification.close();
    };
    debugNotifications("Browser notification displayed.", {
      notificationId: data.notificationId ?? data.runId,
    });
    return;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("agent-replies", {
      name: "Agent replies",
      importance: AndroidImportance.DEFAULT,
    });
  }
  const notificationId = await Notifications.scheduleNotificationAsync({
    content: { title, body, data },
    trigger: null,
  });
  debugNotifications("Native notification scheduled.", {
    notificationId,
    dataNotificationId: data.notificationId ?? data.runId,
  });
}
