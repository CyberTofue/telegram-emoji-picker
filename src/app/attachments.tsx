import { AndroidGrabber } from "@/components/grabber";
import { Icon } from "@/components/icon";
import { useConversations } from "@/lib/conversations-store";
import {
  downloadAgentPcFile,
  fileUrl,
  listFiles,
  type VortexFileEntry,
} from "@/lib/vortex";
import * as ImagePicker from "expo-image-picker";
import type { LucideIcon } from "lucide-react-native";
import {
  Archive,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  File,
  Folder,
  Globe,
  Image as ImageIcon,
  Paintbrush,
  Sparkles,
  Wrench,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
} from "react-native";

const IS_IOS = process.env.EXPO_OS === "ios";

function AttachmentButton({
  icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-1 items-center gap-2 py-3 rounded-xl bg-secondary active:bg-muted border-continuous"
    >
      <Icon
        icon={icon}
        className="w-6 h-6 text-foreground"
      />
      <Text className="text-[13px] font-semibold text-foreground">
        {label}
      </Text>
    </Pressable>
  );
}

async function openCamera() {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return;
  await ImagePicker.launchCameraAsync({
    mediaTypes: ["images"],
  });
}

async function openPhotos() {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return;
  await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
  });
}

function ToggleRow({
  icon,
  label,
  badge,
  value,
  onValueChange,
}: {
  icon: LucideIcon;
  label: string;
  badge?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  return (
    <View className="flex-row items-center px-5 py-3 gap-3.5">
      <Icon
        icon={icon}
        className="w-5 h-5 text-foreground"
      />
      <Text className="flex-1 text-[17px] font-medium text-foreground">
        {label}
      </Text>
      {badge && (
        <View className="px-1.5 py-0.5 rounded bg-muted">
          <Text className="text-[11px] font-medium text-muted-foreground">
            {badge}
          </Text>
        </View>
      )}
      <Switch value={value} onValueChange={onValueChange} />
    </View>
  );
}

function DisclosureRow({
  icon,
  label,
  detail,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  detail: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center px-5 py-3.5 gap-3.5 active:bg-muted"
    >
      <Icon
        icon={icon}
        className="w-5 h-5 text-foreground"
      />
      <Text className="flex-1 text-[17px] font-medium text-foreground">
        {label}
      </Text>
      <Text className="text-[15px] font-medium text-muted-foreground">
        {detail}
      </Text>
      <Icon
        icon={ChevronRight}
        className="w-3 h-3 text-muted-foreground"
      />
    </Pressable>
  );
}

function AgentFilesBrowser({
  agentId,
  onBack,
}: {
  agentId: number | null;
  onBack: () => void;
}) {
  const [path, setPath] = useState(".");
  const [entries, setEntries] = useState<VortexFileEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingPath, setDownloadingPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadId, setReloadId] = useState(0);

  useEffect(() => {
    let active = true;
    if (agentId == null) return;

    void listFiles(agentId, path, 2)
      .then(({ entries: nextEntries }) => {
        if (active) {
          setEntries(nextEntries);
          setError(null);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setEntries([]);
          setError(
            caught instanceof Error
              ? caught.message
              : "Could not load Agent PC files.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [agentId, path, reloadId]);

  const navigateBack = () => {
    if (path === ".") {
      onBack();
      return;
    }
    const parts = path.split("/");
    parts.pop();
    setLoading(true);
    setError(null);
    setPath(parts.join("/") || ".");
  };

  const download = async (entry: VortexFileEntry) => {
    if (agentId == null) return;
    setDownloadingPath(entry.path);
    setError(null);
    try {
      await downloadAgentPcFile(fileUrl(agentId, entry.path));
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not download file.",
      );
    } finally {
      setDownloadingPath(null);
    }
  };

  return (
    <View className="px-5 pt-2 pb-6">
      <Pressable
        onPress={navigateBack}
        className="self-start flex-row items-center gap-1 py-2 active:opacity-70"
      >
        <Icon icon={ChevronLeft} className="h-4 w-4 text-foreground" />
        <Text className="text-[15px] font-medium text-foreground">
          {path === "." ? "Back" : "Parent folder"}
        </Text>
      </Pressable>
      <Text className="mt-2 text-[20px] font-semibold text-foreground">
        Agent files
      </Text>
      <Text className="mb-3 text-[13px] text-muted-foreground">
        Read-only files saved on this agent’s PC.
      </Text>

      {agentId == null ? (
        <Text className="py-4 text-[15px] text-muted-foreground">
          Select an agent to view its files.
        </Text>
      ) : loading ? (
        <ActivityIndicator className="py-6" />
      ) : error ? (
        <View className="gap-2 py-3">
          <Text className="text-[14px] text-red-400">{error}</Text>
          <Pressable
            onPress={() => {
              setLoading(true);
              setError(null);
              setReloadId((current) => current + 1);
            }}
            className="self-start rounded-full bg-secondary px-3 py-2 active:bg-muted"
          >
            <Text className="text-[14px] font-medium text-foreground">
              Retry
            </Text>
          </Pressable>
        </View>
      ) : entries.length === 0 ? (
        <Text className="py-4 text-[15px] text-muted-foreground">
          No files in this folder.
        </Text>
      ) : (
        <View>
          {entries.map((entry) => (
            <Pressable
              key={entry.path}
              disabled={downloadingPath !== null}
              onPress={() => {
                if (entry.is_dir) {
                  setLoading(true);
                  setError(null);
                  setPath(entry.path);
                } else {
                  void download(entry);
                }
              }}
              className="min-h-14 flex-row items-center gap-3 border-b border-border/50 py-2 active:bg-muted"
            >
              <Icon
                icon={entry.is_dir ? Folder : File}
                className="h-5 w-5 text-muted-foreground"
              />
              <View className="min-w-0 flex-1">
                <Text
                  numberOfLines={1}
                  className="text-[15px] font-medium text-foreground"
                >
                  {entry.name}
                </Text>
                {!entry.is_dir && entry.size != null && (
                  <Text className="text-[12px] text-muted-foreground">
                    {entry.size < 1024
                      ? `${entry.size} B`
                      : `${(entry.size / 1024).toFixed(1)} KB`}
                  </Text>
                )}
              </View>
              {downloadingPath === entry.path ? (
                <ActivityIndicator />
              ) : (
                <Icon
                  icon={entry.is_dir ? ChevronRight : Download}
                  className="h-4 w-4 text-muted-foreground"
                />
              )}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export default function AddToChatSheet() {
  const { activeId, conversations } = useConversations();
  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeId,
  );
  const agentId = activeConversation?.agentId ?? null;
  const [research, setResearch] = useState(false);
  const [webSearch, setWebSearch] = useState(true);
  const [showAgentFiles, setShowAgentFiles] = useState(false);

  return (
    <ScrollView className="flex-1 " contentInsetAdjustmentBehavior="automatic">
      <AndroidGrabber />
      {showAgentFiles ? (
        <AgentFilesBrowser
          key={agentId ?? "no-agent"}
          agentId={agentId}
          onBack={() => setShowAgentFiles(false)}
        />
      ) : (
        <>
          {/* Attachment buttons */}
          <View className="flex-row gap-3 px-5 pt-2 pb-4">
            <AttachmentButton
              icon={Camera}
              label="Camera"
              onPress={IS_IOS ? openCamera : undefined}
            />
            <AttachmentButton
              icon={ImageIcon}
              label="Photos"
              onPress={IS_IOS ? openPhotos : undefined}
            />
            <AttachmentButton
              icon={File}
              label="Agent files"
              onPress={() => setShowAgentFiles(true)}
            />
          </View>

          {/* Toggles */}
          <ToggleRow
            icon={Sparkles}
            label="Research"
            value={research}
            onValueChange={setResearch}
          />
          <ToggleRow
            icon={Globe}
            label="Web search"
            badge="Beta"
            value={webSearch}
            onValueChange={setWebSearch}
          />

          {/* Divider */}
          <View className="h-px bg-border mx-5 my-1" />

          {/* Disclosure rows */}
          <DisclosureRow icon={Archive} label="Add to project" detail="None" />
          <DisclosureRow icon={Paintbrush} label="Choose style" detail="Normal" />
          <DisclosureRow icon={Wrench} label="Tool access" detail="Auto" />
        </>
      )}
    </ScrollView>
  );
}
