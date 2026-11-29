import { Text, View } from "react-native";
import { Check, FileUp, Loader, Play } from "lucide-react-native";

import { Icon } from "@/components/icon";
import { Screen } from "@/components/ui/screen";
import { Card, SectionTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { useSession } from "@/services/auth/session-provider";
import { useImportViewModel } from "@/view-models/import/use-import-view-model";

/**
 * Import (#131) — only for staff holding `documents:manage`: pick a file, then follow its processing.
 * Visual only: nothing is uploaded, the steps are the layout of the real flow.
 */
export function ImportView() {
  const { fileName, pickFile, steps, canStart } = useImportViewModel();
  const { t } = useI18n();
  const { colors } = useTheme();
  const { can } = useSession();

  if (!can("import:use")) {
    return (
      <Screen title={t.import.title}>
        <Card>
          <Text style={{ fontSize: 13.5, color: colors.textMuted, lineHeight: 20 }}>{t.import.managerOnly}</Text>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen title={t.import.title} subtitle={t.import.subtitle}>
      <SectionTitle>{t.import.pickFile}</SectionTitle>
      <Card>
        <View style={{ alignItems: "center", gap: 10, paddingVertical: 8 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
            <Icon icon={FileUp} style={{ width: 24, height: 24, color: colors.primary }} />
          </View>
          <Text style={{ fontSize: 13, color: colors.textMuted, textAlign: "center" }}>
            {fileName ? `${t.import.chosen} : ${fileName}` : "PDF, images ou présentations — 50 Mo maximum."}
          </Text>
          <Button label={t.import.pickFile} variant="secondary" onPress={pickFile} fullWidth={false} />
        </View>
      </Card>

      <View style={{ marginTop: 16 }}>
        <SectionTitle>{t.import.processingTitle}</SectionTitle>
        <Card>
          <Text style={{ fontSize: 12.5, color: colors.textMuted, lineHeight: 18, marginBottom: 12 }}>{t.import.processingBody}</Text>
          {steps.map((step, index) => {
            const label =
              step.key === "upload" ? t.import.step1 : step.key === "extract" ? t.import.step2 : t.import.step3;
            const done = step.status === "done";
            const running = step.status === "running";
            return (
              <View key={step.key} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
                <View
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: done ? colors.successSoft : running ? colors.primarySoft : colors.cardMuted,
                  }}
                >
                  <Icon
                    icon={done ? Check : running ? Loader : Play}
                    style={{ width: 14, height: 14, color: done ? colors.success : running ? colors.primary : colors.textMuted }}
                  />
                </View>
                <Text style={{ flex: 1, fontSize: 13.5, color: done || running ? colors.text : colors.textMuted }}>{label}</Text>
                <Badge
                  label={done ? t.import.statusReady : running ? t.import.statusRunning : t.import.statusPending}
                  tone={done ? "success" : running ? "primary" : "neutral"}
                />
              </View>
            );
          })}
        </Card>
      </View>

      <View style={{ marginTop: 16 }}>
        <Button label={t.import.upload} disabled={!canStart} />
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />
        <Text style={{ fontSize: 11.5, color: colors.textMuted }}>{t.common.demo}</Text>
      </View>
    </Screen>
  );
}

