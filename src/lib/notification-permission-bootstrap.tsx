import { useEffect } from "react";

import { requestAgentReplyNotificationsOnAppEnter } from "./notification-preferences";

export function NotificationPermissionBootstrap() {
  useEffect(() => {
    void requestAgentReplyNotificationsOnAppEnter().catch((error: unknown) => {
      console.error("Could not request agent reply notification permission.", error);
    });
  }, []);

  return null;
}
