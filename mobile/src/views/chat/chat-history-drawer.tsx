import { useEffect, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MessageSquare, Plus, User, Users, X } from "lucide-react-native";

import { Icon } from "@/components/icon";
import { OrviaMark, OrviaWordmark } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/rows";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";
import { demoUser } from "@/demo/demo-data";
import { useChatHistoryViewModel } from "@/view-models/chat/use-chat-view-model";
import { useSession } from "@/services/auth/session-provider";

/**
 * The history drawer of the assistant (#131): it slides in from the left over the conversation, lists
 * the previous chats by day and holds the two shortcuts — a new conversation and the groups of the
 * person. Like every AI app, the chat itself stays the main screen and the history lives here.
 */
export function ChatHistoryDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { role } = useSession();
  const user = demoUser(role);

  const panelWidth = Math.min(320, Math.round(width * 0.84));
  // Kept in state rather than a ref: the value is read while rendering the interpolations below.
  const [progress] = useState(() => new Animated.Value(open ? 1 : 0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    // Animated.Value is stable for the life of the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [-panelWidth - 16, 0] });
  const backdropOpacity = progress;

  const { sections } = useChatHistoryViewModel();

  const go = (path: string) => {
    onClose();
    router.push(path as never);
  };

  return (
    <View pointerEvents={open ? "auto" : "none"} style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay, opacity: backdropOpacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t.common.close} />
      </Animated.View>

      <Animated.View
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: panelWidth,
          transform: [{ translateX }],
          backgroundColor: colors.card,
          borderRightWidth: StyleSheet.hairlineWidth,
          borderRightColor: colors.border,
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 12 }}>
          <OrviaMark size={30} />
          <OrviaWordmark width={92} />
          <View style={{ flex: 1 }} />
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.common.close} hitSlop={8}>
            <Icon icon={X} style={{ width: 20, height: 20, color: colors.textMuted }} />
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: 12, gap: 6 }}>
          <DrawerAction
            label={t.chat.newChat}
            icon={Plus}
            primary
            onPress={() => {
              onClose();
              router.replace("/chat");
            }}
          />
          <DrawerAction label={t.groups.title} icon={Users} onPress={() => go("/groups")} />
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 16, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionLabel(colors.textMuted)}>{t.chat.history}</Text>
          {sections.map(([label, chats]) => (
            <View key={label} style={{ marginBottom: 14 }}>
              <Text style={styles.dayLabel(colors.textMuted)}>{label}</Text>
              {chats.map((chat) => (
                <Pressable
                  key={chat.id}
                  onPress={() => go(`/chat/${chat.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={chat.title}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    paddingVertical: 10,
                    paddingHorizontal: 10,
                    borderRadius: RADIUS.md,
                    backgroundColor: pressed ? colors.cardMuted : "transparent",
                  })}
                >
                  <Icon icon={MessageSquare} style={{ width: 16, height: 16, color: chat.unread ? colors.primary : colors.textMuted }} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontFamily: FONTS.brand, fontSize: 13.5, color: colors.text }} numberOfLines={1}>
                      {chat.title}
                    </Text>
                    <Text style={{ fontSize: 11.5, color: colors.textMuted }} numberOfLines={1}>
                      {chat.preview}
                    </Text>
                  </View>
                  {chat.unread ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary }} /> : null}
                </Pressable>
              ))}
            </View>
          ))}
        </ScrollView>

        <Pressable
          onPress={() => go("/profile")}
          accessibilityRole="button"
          accessibilityLabel={t.profile.title}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            marginHorizontal: 12,
            padding: 10,
            borderRadius: RADIUS.md,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.border,
          }}
        >
          <Avatar name={user.fullName} size={34} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: FONTS.brand, fontSize: 13, color: colors.text }} numberOfLines={1}>
              {user.fullName}
            </Text>
            <Text style={{ fontSize: 11, color: colors.textMuted }} numberOfLines={1}>
              {t.roles[user.roleLabelKey]}
            </Text>
          </View>
          <Icon icon={User} style={{ width: 16, height: 16, color: colors.textMuted }} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

function DrawerAction({
  label,
  icon,
  primary,
  onPress,
}: {
  label: string;
  icon: typeof Plus;
  primary?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 11,
        paddingHorizontal: 12,
        borderRadius: RADIUS.md,
        backgroundColor: primary ? colors.primary : colors.cardMuted,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Icon icon={icon} style={{ width: 17, height: 17, color: primary ? "#FFFFFF" : colors.text }} />
      <Text style={{ fontFamily: FONTS.brand, fontSize: 14, color: primary ? "#FFFFFF" : colors.text }}>{label}</Text>
    </Pressable>
  );
}

const styles = {
  sectionLabel: (color: string) => ({
    fontFamily: FONTS.brand,
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: "uppercase" as const,
    color,
    marginBottom: 10,
  }),
  dayLabel: (color: string) => ({
    fontSize: 11,
    color,
    marginBottom: 2,
    marginLeft: 4,
  }),
};
