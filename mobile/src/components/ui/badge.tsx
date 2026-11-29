import { Text, View } from "react-native";

import { useTheme } from "@/theme/theme-provider";
import { RADIUS } from "@/theme/tokens";

export type BadgeTone = "primary" | "success" | "danger" | "warning" | "neutral";

/** The pill of the portal (status, offline, processing…), in the app. */
export function Badge({ label, tone = "neutral" }: { label: string; tone?: BadgeTone }) {
  const { colors } = useTheme();

  const map: Record<BadgeTone, { bg: string; fg: string }> = {
    primary: { bg: colors.primarySoft, fg: colors.primary },
    success: { bg: colors.successSoft, fg: colors.success },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    neutral: { bg: colors.cardMuted, fg: colors.textMuted },
  };
  const { bg, fg } = map[tone];

  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 9, paddingVertical: 3, borderRadius: RADIUS.pill, alignSelf: "flex-start" }}>
      <Text style={{ color: fg, fontSize: 11, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}
