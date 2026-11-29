import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Menu, Plus, Send } from "lucide-react-native";

import { Icon } from "@/components/icon";
import { OrviaMark } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";
import { useSession } from "@/services/auth/session-provider";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { ChatHistoryDrawer } from "./chat-history-drawer";

/**
 * A new conversation (#131) — the landing screen after the demo sign-in, like a web AI app: the
 * assistant mark, a greeting, a few suggestions and the composer. The previous conversations are in the
 * drawer on the left, not on a list screen.
 */
export function NewChatView() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { session } = useSession();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [question, setQuestion] = useState("");
  // Edge-to-edge: the keyboard overlays the window, so the composer is lifted by its height (#131).
  const keyboardHeight = useKeyboardHeight();

  const suggestions = t.chat.suggestions;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingBottom: keyboardHeight }}>
      <View
        style={{
          paddingTop: insets.top + 6,
          paddingHorizontal: 12,
          paddingBottom: 8,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Pressable
          onPress={() => setDrawerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t.chat.history}
          hitSlop={8}
          style={{
            width: 38,
            height: 38,
            borderRadius: RADIUS.md,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.cardMuted,
          }}
        >
          <Icon icon={Menu} style={{ width: 20, height: 20, color: colors.text }} />
        </Pressable>
        <Text style={{ flex: 1, fontFamily: FONTS.brand, fontSize: 16, color: colors.text }} numberOfLines={1}>
          {t.chat.newChat}
        </Text>
        <Pressable
          onPress={() => setDrawerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t.chat.history}
          hitSlop={8}
          style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center" }}
        >
          <Icon icon={Plus} style={{ width: 20, height: 20, color: colors.textMuted }} />
        </Pressable>
      </View>

      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 24 }} showsVerticalScrollIndicator={false}>
          <View style={{ alignItems: "center", gap: 10 }}>
            <OrviaMark size={56} />
            <Text style={{ fontFamily: FONTS.brand, fontSize: 23, color: colors.text, textAlign: "center", maxWidth: width * 0.8 }}>
              {t.chat.greeting.replace("{name}", session.user.fullName.split(" ")[0] ?? "")}
            </Text>
            <Text style={{ fontSize: 13.5, lineHeight: 20, color: colors.textMuted, textAlign: "center", maxWidth: width * 0.82 }}>
              {t.chat.emptyBody}
            </Text>
          </View>

          <View style={{ gap: 8, marginTop: 22 }}>
            {suggestions.map((suggestion) => (
              <Pressable
                key={suggestion}
                onPress={() => setQuestion(suggestion)}
                accessibilityRole="button"
                accessibilityLabel={suggestion}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderRadius: RADIUS.lg,
                  borderWidth: 1,
                  borderColor: pressed ? colors.primary : colors.border,
                  backgroundColor: colors.card,
                })}
              >
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontFamily: FONTS.brand, fontSize: 12, color: colors.primary }}>?</Text>
                </View>
                <Text style={{ flex: 1, fontSize: 13.5, color: colors.text }} numberOfLines={2}>
                  {suggestion}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 18 }}>
            <Badge label={t.common.demo} tone="neutral" />
          </View>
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
              onPress={() => setDrawerOpen(true)}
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
        </View>
      </View>

      <ChatHistoryDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </View>
  );
}
