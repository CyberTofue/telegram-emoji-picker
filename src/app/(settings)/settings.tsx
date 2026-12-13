import { Icon } from "@/components/icon";
import { Link } from "expo-router";
import {
  getAgentReplyNotificationsEnabled,
  setAgentReplyNotificationsEnabled,
} from "@/lib/notification-preferences";
import type { LucideIcon } from "lucide-react-native";
import {
  Bell,
  Bug,
  ChevronRight,
  CircleDollarSign,
  CircleUser,
  Globe,
  LayoutGrid,
  Link2,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
  SunMoon,
  TrendingUp,
  Users,
  Vibrate,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";

export default function SettingsScreen() {
  const [hapticFeedback, setHapticFeedback] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationsReady, setNotificationsReady] = useState(false);
  const [notificationsBusy, setNotificationsBusy] = useState(false);
  const [notificationError, setNotificationError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void getAgentReplyNotificationsEnabled()
      .then((enabled) => {
        if (!cancelled) setNotificationsEnabled(enabled);
      })
      .catch((error: unknown) => {
        console.error("Could not load notification preferences.", error);
        if (!cancelled) {
          setNotificationError("Could not load notification preferences.");
        }
      })
      .finally(() => {
        if (!cancelled) setNotificationsReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onNotificationsChange = useCallback(async (enabled: boolean) => {
    setNotificationsBusy(true);
    setNotificationError(null);
    try {
      await setAgentReplyNotificationsEnabled(enabled);
      setNotificationsEnabled(enabled);
    } catch (error) {
      setNotificationError(
        error instanceof Error
          ? error.message
          : "Could not update notification preferences.",
      );
    } finally {
      setNotificationsBusy(false);
    }
  }, []);

  return (
    <ScrollView
      className="flex-1 bg-background text-foreground"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="android:pb-safe"
    >
      {/* Email */}
      <View className="mx-5 mt-4 mb-5 bg-muted rounded-xl px-4 py-3 border-continuous">
        <Text
          selectable
          className="text-[15px] font-medium text-foreground"
        >
          developer@expo.dev
        </Text>
      </View>

      {/* Account */}
      <SettingsRow
        icon={CircleUser}
        label="Profile"
        href="/(settings)/profile"
      />
      <SettingsRow icon={CircleDollarSign} label="Billing" detail="Max plan" />
      <SettingsRow icon={TrendingUp} label="Usage" />

      <SectionDivider />

      {/* Features */}
      <SettingsRow
        icon={SlidersHorizontal}
        label="Capabilities"
        href="/(settings)/capabilities"
      />
      <SettingsRow icon={LayoutGrid} label="Connectors" />
      <SettingsRow icon={Users} label="Permissions" />

      <SectionDivider />

      {/* Preferences */}
      <SettingsRow icon={SunMoon} label="Appearance" detail="System" />
      <SettingsRow icon={Globe} label="Speech language" detail="EN" />
      <SettingsToggleRow
        icon={Bell}
        label="Agent reply notifications"
        value={notificationsEnabled}
        disabled={!notificationsReady || notificationsBusy}
        onValueChange={(enabled) => void onNotificationsChange(enabled)}
      />
      {notificationError ? (
        <Text className="px-5 pb-3 text-sm text-red-500">
          {notificationError}
        </Text>
      ) : null}
      <SettingsRow icon={ShieldCheck} label="Privacy" />
      <SettingsRow icon={Link2} label="Shared links" />
      {__DEV__ ? (
        <>
          <SectionDivider />
          <SettingsRow
            icon={Bug}
            label="Diagnostics"
            href="/(settings)/vortex-diagnostics"
          />
        </>
      ) : null}

      <SectionDivider />

      {/* Toggles */}
      <SettingsToggleRow
        icon={Vibrate}
        label="Haptic feedback"
        value={hapticFeedback}
        onValueChange={setHapticFeedback}
      />

      <SectionDivider />

      {/* Log out */}
      <Pressable className="flex-row items-center px-5 py-3.5 gap-4 active:bg-muted">
        <Icon
          icon={LogOut}
          className="w-5 h-5 text-foreground"
        />
        <Text className="text-[17px] font-medium text-foreground">
          Log out
        </Text>
      </Pressable>
    </ScrollView>
  );
}

function SectionDivider() {
  return <View className="h-px bg-border mx-5" />;
}

function SettingsRow({
  icon,
  label,
  detail,
  href,
}: {
  icon: LucideIcon;
  label: string;
  detail?: string;
  href?: string;
}) {
  const content = (
    <View className="flex-row items-center px-5 py-3.5 gap-4 active:bg-muted">
      <Icon
        icon={icon}
        className="w-5 h-5 text-foreground"
      />
      <Text className="flex-1 text-[17px] font-medium text-foreground">
        {label}
      </Text>
      {detail && (
        <Text className="text-[15px] font-medium text-muted-foreground">
          {detail}
        </Text>
      )}
      <Icon
        icon={ChevronRight}
        className="w-3.5 h-3.5 text-muted-foreground"
      />
    </View>
  );

  if (href) {
    return (
      <Link href={href as any} asChild>
        <Pressable>{content}</Pressable>
      </Link>
    );
  }

  return <Pressable>{content}</Pressable>;
}

function SettingsToggleRow({
  icon,
  label,
  value,
  onValueChange,
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View className="flex-row items-center px-5 py-3 gap-4">
      <Icon
        icon={icon}
        className="w-5 h-5 text-foreground"
      />
      <Text className="flex-1 text-[17px] font-medium text-foreground">
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
      />
    </View>
  );
}
