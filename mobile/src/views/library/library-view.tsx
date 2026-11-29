import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, FileText, Folder, Users } from "lucide-react-native";
import { useRouter } from "expo-router";

import { Icon } from "@/components/icon";
import { Screen } from "@/components/ui/screen";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { StateSwitcher } from "@/components/ui/state-switcher";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";
import type { Space } from "@/models";
import { useSession } from "@/services/auth/session-provider";
import { useSpacesViewModel } from "@/view-models/library/use-library-view-model";

const SPACE_ICON = { contract: FileText, people: Users, project: Folder } as const;

/** Library home (#131): the spaces of the workspace, with the number of documents in each. */
export function LibraryView() {
  const { spaces, state, setState } = useSpacesViewModel();
  const { t } = useI18n();
  const { session } = useSession();
  const router = useRouter();

  return (
    <Screen title={t.library.title} subtitle={session.user.workspaceName}>
      {state === "loading" ? (
        <LoadingState />
      ) : state === "error" ? (
        <ErrorState message="Impossible de charger les espaces." onRetry={() => setState("default")} />
      ) : spaces.length === 0 ? (
        <EmptyState title={t.library.emptyTitle} body={t.library.emptyBody} />
      ) : (
        <FlatList
          data={spaces}
          keyExtractor={(item) => item.id}
          scrollEnabled={false}
          contentContainerStyle={{ gap: 8 }}
          renderItem={({ item }) => (
            <SpaceCard space={item} onPress={() => router.push(`/library/${item.id}`)} />
          )}
        />
      )}
      <StateSwitcher value={state} onChange={setState} />
    </Screen>
  );
}


function SpaceCard({ space, onPress }: { space: Space; onPress: () => void }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const SpaceIcon = SPACE_ICON[space.icon];

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={space.name}>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
            <Icon icon={SpaceIcon} style={{ width: 20, height: 20, color: colors.primary }} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: FONTS.brand, fontSize: 16, color: colors.text }} numberOfLines={1}>
              {space.name}
            </Text>
            <Text style={{ fontSize: 12.5, color: colors.textMuted, marginTop: 2 }} numberOfLines={1}>
              {space.description} · {space.documentCount} {t.library.documents.toLowerCase()}
            </Text>
          </View>
          <Icon icon={ChevronRight} style={{ width: 18, height: 18, color: colors.textMuted }} />
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  icon: { width: 44, height: 44, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center" },
});
