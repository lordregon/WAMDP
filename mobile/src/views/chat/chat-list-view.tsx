import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, MessageSquare, Plus } from "lucide-react-native";
import { useRouter } from "expo-router";

import { Icon } from "@/components/icon";
import { Screen } from "@/components/ui/screen";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { StateSwitcher } from "@/components/ui/state-switcher";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";
import type { Chat } from "@/models";
import { useChatListViewModel } from "@/view-models/chat/use-chat-view-model";

/** Conversations list (#131): the history of the assistant, with the new-conversation action. */
export function ChatListView() {
  const { chats, state, setState } = useChatListViewModel();
  const { t } = useI18n();
  const { colors } = useTheme();
  const router = useRouter();

  return (
    <Screen
      title={t.chat.title}
      subtitle={t.common.demo}
      right={
        <Pressable
          onPress={() => router.push("/chat/chat-1")}
          accessibilityRole="button"
          accessibilityLabel={t.chat.newChat}
          style={[styles.newButton, { backgroundColor: colors.primary }]}
        >
          <Icon icon={Plus} style={{ width: 20, height: 20, color: "#FFFFFF" }} />
        </Pressable>
      }
    >
      {state === "loading" ? (
        <LoadingState />
      ) : state === "error" ? (
        <ErrorState message="L'assistant est momentanément indisponible." onRetry={() => setState("default")} />
      ) : chats.length === 0 ? (
        <EmptyState title={t.chat.emptyTitle} body={t.chat.emptyBody} actionLabel={t.chat.newChat} onAction={() => setState("default")} />
      ) : (
        <FlatList
          data={chats}
          keyExtractor={(item) => item.id}
          scrollEnabled={false}
          contentContainerStyle={{ gap: 8 }}
          renderItem={({ item }) => <ChatCard chat={item} onPress={() => router.push(`/chat/${item.id}`)} />}
        />
      )}
      <StateSwitcher value={state} onChange={setState} />
    </Screen>
  );
}

function ChatCard({ chat, onPress }: { chat: Chat; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={chat.title}>
      <Card>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={[styles.chatIcon, { backgroundColor: colors.primarySoft }]}>
            <Icon icon={MessageSquare} style={{ width: 18, height: 18, color: colors.primary }} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text style={{ fontFamily: FONTS.brand, fontSize: 15, color: colors.text, flexShrink: 1 }} numberOfLines={1}>
                {chat.title}
              </Text>
              {chat.unread ? <View style={[styles.dot, { backgroundColor: colors.primary }]} /> : null}
            </View>
            <Text style={{ fontSize: 12.5, color: colors.textMuted, marginTop: 2 }} numberOfLines={2}>
              {chat.preview}
            </Text>
            <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }}>{chat.whenLabel}</Text>
          </View>
          <Icon icon={ChevronRight} style={{ width: 18, height: 18, color: colors.textMuted }} />
        </View>
      </Card>
    </Pressable>
  );
}

/** Small chip used under an assistant answer to show the documents behind it. */
export function SourceChip({ label }: { label: string }) {
  return <Badge label={label} tone="primary" />;
}

const styles = StyleSheet.create({
  newButton: { width: 40, height: 40, borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center" },
  chatIcon: { width: 40, height: 40, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center" },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
