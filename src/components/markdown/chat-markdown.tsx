import * as WebBrowser from "expo-web-browser";
import React from "react";
import {
  Alert,
  Linking,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useCSSVariable } from "uniwind";
import { downloadAgentPcFile, isAgentPcFileUrl } from "@/lib/vortex";
import Markdown from "./markdown";

const VAR_NAMES = [
  "--app-foreground",
  "--app-muted-foreground",
  "--app-border",
  "--app-secondary",
  "--app-muted",
  "--app-accent",
  // Tailwind blue
  "--color-blue-400",
] as const;

/**
 * Convert single newlines to hard breaks (two trailing spaces) so they render
 * the same way they appear during streaming. Skips fenced code blocks.
 */
function preserveNewlines(md: string): string {
  return md.replace(/(```[\s\S]*?```)|(\n)/g, (match, codeBlock) =>
    codeBlock ? match : "  \n",
  );
}

export function ChatMarkdown({ children }: { children: string }) {
  const [text, text2, border, bg2, bg3, fill3, link] = useCSSVariable(
    VAR_NAMES as unknown as string[],
  ) as string[];

  const isWeb = process.env.EXPO_OS === "web";
  const baseFontSize = isWeb ? 13 : 16;
  const baseLineHeight = isWeb ? 21.5 : 22;

  // Only overrides — defaults from utils.ts are merged automatically
  const markdownStyles = {
    heading1: { fontSize: 24, lineHeight: 30, fontWeight: "700" as const, color: text },
    heading2: { fontSize: 20, lineHeight: 28, fontWeight: "700" as const, color: text },
    heading3: { fontSize: 18, lineHeight: 26, fontWeight: "700" as const, color: text },
    heading4: { fontSize: 16, lineHeight: 24, fontWeight: "700" as const, color: text },
    heading5: { fontSize: 14, lineHeight: 22, fontWeight: "700" as const, color: text },
    heading6: { fontSize: 12, lineHeight: 20, fontWeight: "700" as const, color: text },
    paragraph: {
      fontSize: baseFontSize,
      lineHeight: baseLineHeight,
      fontWeight: "500" as const,
      marginVertical: 0,
    },
    strong: { color: text, fontWeight: "700" as const },
    emphasis: { color: text, fontStyle: "italic" as const },
    delete: { color: text, textDecorationLine: "line-through" as const },
    text: { color: text },
    thematicBreak: { backgroundColor: border },
    blockquote: { backgroundColor: bg3, borderColor: border, paddingHorizontal: 8 },
    codeContainer: { backgroundColor: fill3, padding: 12, borderRadius: 8 },
    codeText: {
      fontSize: isWeb ? 12 : 14,
      color: text,
      fontFamily: Platform.select({ ios: "ui-monospace", default: "monospace" }),
    },
    inlineCode: {
      fontFamily: Platform.select({ ios: "ui-monospace", default: "monospace" }),
      paddingHorizontal: 4,
      fontSize: isWeb ? 12 : 15,
      color: text,
      fontWeight: "500" as const,
      overflow: "hidden" as const,
      borderRadius: 4,
      backgroundColor: fill3,
    },
    link: { fontSize: baseFontSize, fontWeight: "500" as const, color: link },
    image: { height: 200, aspectRatio: 16 / 9, backgroundColor: fill3, borderRadius: 8 },
    listBullet: { color: text2, fontVariant: ["tabular-nums" as const], marginRight: 8 },
    table: {
      borderColor: border,
      borderRadius: 8,
      borderWidth: 1,
      overflow: "hidden" as const,
      marginVertical: 6,
    },
    tableRow: { borderBottomColor: border },
    tableHeaderRow: { backgroundColor: bg2 },
    tableCell: {
      minWidth: 112,
      padding: 10,
      borderRightColor: border,
    },
    tableHeaderCell: { backgroundColor: bg2 },
    tableCellText: {
      color: text,
      fontSize: isWeb ? 12 : 14,
      fontWeight: "500" as const,
    },
    tableHeaderCellText: { color: text, fontWeight: "700" as const },
  };

  return (
    <Markdown
      styles={markdownStyles}
      onLinkPress={(url) => {
        if (isAgentPcFileUrl(url)) {
          void downloadAgentPcFile(url).catch((error: unknown) => {
            Alert.alert(
              "Download failed",
              error instanceof Error ? error.message : "The file could not be downloaded.",
            );
          });
          return;
        }
        if (process.env.EXPO_OS === "web") {
          Linking.openURL(url);
        } else {
          WebBrowser.openBrowserAsync(url, {
            presentationStyle: WebBrowser.WebBrowserPresentationStyle.AUTOMATIC,
          });
        }
      }}
      renderRules={{
        root: ({ node, children }) => (
          <View key={node.key} className="gap-2">
            {children}
          </View>
        ),
        listItem: ({ node, styles, children, extras }) => (
          <View key={node.key} style={styles.listItem as any}>
            {extras?.customListStyleType ? (
              extras.customListStyleType
            ) : (
              <Text
                style={[
                  styles.listBullet as any,
                  extras?.ordered
                    ? fullStyles.orderedBullet
                    : fullStyles.unorderedBullet,
                ]}
              >
                {extras?.listStyleType}
              </Text>
            )}
            <View style={styles.listItemContent as any}>{children}</View>
          </View>
        ),
      }}
      markdown={preserveNewlines(children)}
    />
  );
}

const fullStyles = StyleSheet.create({
  orderedBullet: {
    fontFamily: Platform.select({ ios: "ui-monospace", default: "monospace" }),
    fontWeight: "normal",
  },
  unorderedBullet: {
    fontSize: 18,
    fontWeight: "900",
  },
});
