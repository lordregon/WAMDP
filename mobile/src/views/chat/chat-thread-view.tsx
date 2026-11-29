import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Menu, Send, WifiOff } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { OrviaMark } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";
import { useChatThreadViewModel } from "@/view-models/chat/use-chat-view-model";
import { ChatHistoryDrawer } from "./chat-history-drawer";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";

/**
 * One conversation (#131): the chat thread as it looks today, dressed in the Orvia theme — assistant
 * answers flat on the background with their source chips, the user in a blue bubble, and the composer
 * above the keyboard. The history of the conversations slides in from the left.
 */
export function ChatThreadView({ chatId }: { chatId: string }) {
  const { messages, question, setQuestion, send, chat } = useChatThreadViewModel(chatId);
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [offline] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Edge-to-edge: the keyboard overlays the window, so the composer is lifted by its height (#131).
  const keyboardHeight = useKeyboardHeight();

  // Opening the keyboard moves the whole thread up: keep the last message in view.
  useEffect(() => {
    if (keyboardHeight === 0) return;
    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(timer);
  }, [keyboardHeight]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingBottom: keyboardHeight }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 12, paddingBottom: 10, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          onPress={() => setDrawerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t.chat.history}
          hitSlop={8}
          style={{ width: 36, height: 36, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.cardMuted }}
        >
          <Icon icon={Menu} style={{ width: 19, height: 19, color: colors.text }} />
        </Pressable>
        <OrviaMark size={26} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: FONTS.brand, fontSize: 16, color: colors.text }} numberOfLines={1}>
            {chat?.title ?? t.chat.title}
          </Text>
          <Text style={{ fontSize: 11.5, color: colors.textMuted }}>{t.common.demo}</Text>
        </View>
        {offline ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Icon icon={WifiOff} style={{ width: 14, height: 14, color: colors.warning }} />
            <Text style={{ fontSize: 11, color: colors.warning }}>{t.common.offline}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {messages.map((message) =>
            message.from === "user" ? (
              <View key={message.id} style={{ alignSelf: "flex-end", maxWidth: "82%", gap: 4 }}>
                <View style={[styles.bubble, { backgroundColor: colors.primarySoft }]}>
                  <Text style={{ fontSize: 15, lineHeight: 21, color: colors.text }} selectable>
                    {message.text}
                  </Text>
                </View>
                <Text style={{ fontSize: 10.5, color: colors.textMuted, alignSelf: "flex-end" }}>
                  {message.pending ? t.chat.pending : message.at}
                </Text>
              </View>
            ) : (
              <View key={message.id} style={{ gap: 8 }}>
                <Text style={{ fontSize: 15, lineHeight: 22, color: colors.text }} selectable>
                  {message.text}
                </Text>
                {message.sources?.length ? (
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", color: colors.textMuted }}>
                      {t.chat.sources}
                    </Text>
                    <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                      {message.sources.map((source) => (
                        <Badge key={source} label={source} tone="primary" />
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            )
          )}
        </ScrollView>

        <View
          style={{
            paddingHorizontal: 16,
            paddingBottom: keyboardHeight > 0 ? 10 : insets.bottom + 10,
            paddingTop: 8,
            borderTopWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.card,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              gap: 8,
              backgroundColor: colors.cardMuted,
              borderRadius: RADIUS.lg,
              paddingLeft: 14,
              paddingRight: 6,
              paddingVertical: 6,
            }}
          >
            <TextInput
              value={question}
              onChangeText={setQuestion}
              placeholder={t.chat.placeholder}
              placeholderTextColor={colors.textMuted}
              multiline
              style={{ flex: 1, fontSize: 15, color: colors.text, maxHeight: 120, paddingVertical: 8 }}
              accessibilityLabel={t.chat.placeholder}
            />
            <Pressable
              onPress={send}
              accessibilityRole="button"
              accessibilityLabel={t.chat.send}
              style={{
                width: 38,
                height: 38,
                borderRadius: RADIUS.pill,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: question.trim() ? colors.primary : colors.border,
              }}
            >
              <Icon icon={Send} style={{ width: 18, height: 18, color: question.trim() ? "#FFFFFF" : colors.textMuted }} />
            </Pressable>
          </View>
          {offline ? (
            <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 6, textAlign: "center" }}>{t.chat.offlineNote}</Text>
          ) : null}
        </View>
      </View>

      <ChatHistoryDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </View>
  );
}

const styles = {
  bubble: { borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingVertical: 10 },
} as const;
