import { AlertTriangle, Inbox } from "lucide-react-native";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { Button } from "./button";
import { Icon } from "@/components/icon";

/**
 * The three states of a list (#131): empty, loading and error, in one component so every screen shows
 * them the same way. `error` offers a retry; nothing is fetched, the screens switch the state by hand.
 */
export function EmptyState({ title, body, actionLabel, onAction }: { title: string; body: string; actionLabel?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  const { t } = useI18n();

  return (
    <View style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: 24, gap: 10 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
        <Icon icon={Inbox} style={{ width: 24, height: 24, color: colors.primary }} />
      </View>
      <Text style={{ fontFamily: FONTS.brand, fontSize: 17, color: colors.text, textAlign: "center" }}>{title}</Text>
      <Text style={{ fontSize: 13, lineHeight: 19, color: colors.textMuted, textAlign: "center" }}>{body}</Text>
      {actionLabel ? (
        <Button label={actionLabel} onPress={onAction} fullWidth={false} style={{ marginTop: 6 }} />
      ) : (
        <Text style={{ fontSize: 11, color: colors.textMuted, opacity: 0.7 }}>{t.common.demo}</Text>
      )}
    </View>
  );
}

export function LoadingState({ label }: { label?: string }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={{ alignItems: "center", paddingVertical: 48, gap: 12 }}>
      <ActivityIndicator color={colors.primary} />
      <Text style={{ fontSize: 13, color: colors.textMuted }}>{label ?? t.common.loading}</Text>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: 24, gap: 10 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.dangerSoft, alignItems: "center", justifyContent: "center" }}>
        <Icon icon={AlertTriangle} style={{ width: 24, height: 24, color: colors.danger }} />
      </View>
      <Text style={{ fontSize: 13, color: colors.textMuted, textAlign: "center", lineHeight: 19 }}>{message}</Text>
      <Pressable onPress={onRetry} style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
        <Text style={{ color: colors.primary, fontFamily: FONTS.brand, fontSize: 13 }}>{t.common.retry}</Text>
      </Pressable>
    </View>
  );
}
