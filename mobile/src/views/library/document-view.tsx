import { Image, StyleSheet, Text, View } from "react-native";

import { Screen } from "@/components/ui/screen";
import { Badge } from "@/components/ui/badge";
import { Card, SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { useSession } from "@/services/auth/session-provider";
import { useDocumentViewModel } from "@/view-models/library/use-library-view-model";
import { Download, Trash2 } from "lucide-react-native";

/** One document (#131): the preview placeholder, its metadata and the offline action. */
export function DocumentView({ documentId }: { documentId: string }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { session, can } = useSession();
  const { document, space } = useDocumentViewModel(documentId);

  if (!document) {
    return (
      <Screen title={t.library.document}>
        <EmptyState title={t.library.emptyTitle} body={t.library.emptyBody} />
      </Screen>
    );
  }

  return (
    <Screen title={document.title} subtitle={`${space?.name ?? ""} · ${document.sizeLabel}`}>
      <View style={[styles.preview, { backgroundColor: colors.preview }]}>
        <Image source={require("../../../assets/brand/orvia-mark.png")} style={{ width: 46, height: 46, opacity: 0.32 }} />
        <Text style={{ fontSize: 12.5, color: colors.textMuted, textAlign: "center", paddingHorizontal: 24, lineHeight: 18 }}>
          {t.library.preview} · {t.library.previewNote}
        </Text>
      </View>

      <SectionTitle>{t.library.document}</SectionTitle>
      <Card>
        <MetaRow label={t.library.updated} value={document.updatedLabel} />
        <MetaRow label={t.profile.workspace} value={session.user.workspaceName} />
        <MetaRow label={t.chat.sources} value={document.audience} />
      </Card>

      <View style={{ flexDirection: "row", gap: 6, marginTop: 12, flexWrap: "wrap" }}>
        {document.offline ? <Badge label={t.library.offlineReady} tone="primary" /> : null}
        {document.status === "processing" ? <Badge label={t.library.processing} tone="warning" /> : null}
        {document.status === "failed" ? <Badge label={t.library.failed} tone="danger" /> : null}
      </View>

      {can("documents:offline") ? (
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button
            label={document.offline ? t.library.removeOffline : t.library.availableOffline}
            icon={document.offline ? Trash2 : Download}
            variant={document.offline ? "secondary" : "primary"}
          />
          <Button label={t.library.download} variant="ghost" icon={Download} />
        </View>
      ) : null}
    </Screen>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.metaRow}>
      <Text style={{ fontSize: 12.5, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontSize: 13, color: colors.text, flexShrink: 1, textAlign: "right" }} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: {
    height: 220,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 16,
    paddingVertical: 8,
  },
});
