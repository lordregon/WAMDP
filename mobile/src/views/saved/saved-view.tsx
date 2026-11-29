import { FlatList, Pressable, Text, View } from "react-native";
import { Bookmark, Trash2 } from "lucide-react-native";

import { Icon } from "@/components/icon";
import { Screen } from "@/components/ui/screen";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { StateSwitcher } from "@/components/ui/state-switcher";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";
import { useSavedViewModel } from "@/view-models/saved/use-saved-view-model";

/** Saved answers (#131): what the person kept from a conversation. */
export function SavedView() {
  const { answers, remove, state, setState } = useSavedViewModel();
  const { t } = useI18n();
  const { colors } = useTheme();

  return (
    <Screen title={t.saved.title} subtitle={t.common.demo}>
      {state === "loading" ? (
        <LoadingState />
      ) : state === "error" ? (
        <ErrorState message="Impossible de charger les réponses enregistrées." onRetry={() => setState("default")} />
      ) : answers.length === 0 ? (
        <EmptyState title={t.saved.emptyTitle} body={t.saved.emptyBody} />
      ) : (
        <FlatList
          data={answers}
          keyExtractor={(item) => item.id}
          scrollEnabled={false}
          contentContainerStyle={{ gap: 8 }}
          renderItem={({ item }) => (
            <Card>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ width: 32, height: 32, borderRadius: RADIUS.sm, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
                  <Icon icon={Bookmark} style={{ width: 16, height: 16, color: colors.primary }} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontFamily: FONTS.brand, fontSize: 14.5, color: colors.text }} numberOfLines={2}>
                    {item.question}
                  </Text>
                  <Text style={{ fontSize: 12.5, color: colors.textMuted, marginTop: 4, lineHeight: 18 }} numberOfLines={3}>
                    {item.answer}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 6 }}>
                    {t.saved.savedOn} {item.savedLabel} · {item.chatTitle}
                  </Text>
                </View>
                <Pressable onPress={() => remove(item.id)} accessibilityRole="button" accessibilityLabel={t.saved.remove} hitSlop={8}>
                  <Icon icon={Trash2} style={{ width: 17, height: 17, color: colors.textMuted }} />
                </Pressable>
              </View>
            </Card>
          )}
        />
      )}
      <StateSwitcher value={state} onChange={setState} />
    </Screen>
  );
}
