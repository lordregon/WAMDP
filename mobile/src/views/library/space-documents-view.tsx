import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, FileText, Images, Presentation } from "lucide-react-native";
import { useRouter } from "expo-router";

import { Icon } from "@/components/icon";
import { Screen } from "@/components/ui/screen";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { StateSwitcher } from "@/components/ui/state-switcher";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";
import type { DocumentItem } from "@/models";
import { useSpaceDocumentsViewModel } from "@/view-models/library/use-library-view-model";

const KIND_ICON = { pdf: FileText, image: Images, slides: Presentation } as const;

/** The documents of one space (#131): a card per document with its processing/offline state. */
export function SpaceDocumentsView({ spaceId }: { spaceId: string }) {
  const { space, documents, state, setState } = useSpaceDocumentsViewModel(spaceId);
  const { t } = useI18n();
  const router = useRouter();

  return (
    <Screen title={space?.name ?? t.library.documents} subtitle={space?.description}>
      {state === "loading" ? (
        <LoadingState />
      ) : state === "error" ? (
        <ErrorState message="Impossible de charger les documents de cet espace." onRetry={() => setState("default")} />
      ) : documents.length === 0 ? (
        <EmptyState title={t.library.emptyTitle} body={t.library.emptyBody} />
      ) : (
        <FlatList
          data={documents}
          keyExtractor={(item) => item.id}
          scrollEnabled={false}
          contentContainerStyle={{ gap: 8 }}
          renderItem={({ item }) => (
            <DocumentCard document={item} onPress={() => router.push(`/library/document/${item.id}`)} />
          )}
        />
      )}
      <StateSwitcher value={state} onChange={setState} />
    </Screen>
  );
}

function DocumentCard({ document, onPress }: { document: DocumentItem; onPress: () => void }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const KindIcon = KIND_ICON[document.kind];

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={document.title}>
      <Card>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={styles.kindBadge}>
            <Icon icon={KindIcon} style={{ width: 20, height: 20, color: colors.primary }} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: FONTS.brand, fontSize: 15, color: colors.text }} numberOfLines={2}>
              {document.title}
            </Text>
            <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
              {document.sizeLabel} · {t.library.updated} {document.updatedLabel}
            </Text>
          </View>
          <Icon icon={ChevronRight} style={{ width: 18, height: 18, color: colors.textMuted }} />
        </View>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
          {document.offline ? <Badge label={t.library.offlineReady} tone="primary" /> : null}
          {document.status === "processing" ? <Badge label={t.library.processing} tone="warning" /> : null}
          {document.status === "failed" ? <Badge label={t.library.failed} tone="danger" /> : null}
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  kindBadge: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
});
