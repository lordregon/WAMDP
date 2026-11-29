import { Text, View } from "react-native";
import { Bookmark, GraduationCap, MessageSquare, Upload } from "lucide-react-native";

import { OrviaMark, OrviaWordmark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";

/**
 * Sign-in screen (#131) — visual only: the Google button calls `onContinue` (the route opens the tabs)
 * so the screens behind it can be reviewed. The real OAuth flow comes with the authentication issue.
 */
export function LoginView({ onContinue }: { onContinue?: () => void }) {
  const { colors } = useTheme();
  const { t } = useI18n();

  const highlights = [
    { icon: MessageSquare, label: t.tabs.chat },
    { icon: GraduationCap, label: t.tabs.library },
    { icon: Bookmark, label: t.tabs.saved },
    { icon: Upload, label: t.tabs.import },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.card, paddingHorizontal: 24, justifyContent: "center" }}>
      <View style={{ alignItems: "center", gap: 14 }}>
        <OrviaMark size={76} />
        <OrviaWordmark width={200} />
        <Text style={{ fontSize: 14.5, lineHeight: 21, color: colors.textMuted, textAlign: "center", maxWidth: 300 }}>
          {t.auth.tagline}
        </Text>
      </View>

      <View style={{ flexDirection: "row", justifyContent: "center", gap: 10, marginTop: 26 }}>
        {highlights.map((item) => (
          <View
            key={item.label}
            style={{
              alignItems: "center",
              gap: 6,
              paddingVertical: 12,
              paddingHorizontal: 14,
              borderRadius: RADIUS.md,
              backgroundColor: colors.cardMuted,
              minWidth: 72,
            }}
          >
            <Icon icon={item.icon} style={{ width: 18, height: 18, color: colors.primary }} />
            <Text style={{ fontSize: 10.5, color: colors.textMuted }}>{item.label}</Text>
          </View>
        ))}
      </View>

      <View style={{ marginTop: 30, gap: 10 }}>
        <Button label={t.auth.google} onPress={onContinue} />
        <Text style={{ fontSize: 11.5, color: colors.textMuted, textAlign: "center", lineHeight: 16 }}>{t.auth.note}</Text>
      </View>

      <View
        style={{
          marginTop: 26,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          backgroundColor: colors.primarySoft,
          borderRadius: RADIUS.lg,
          padding: 14,
        }}
      >
        <Icon icon={GraduationCap} style={{ width: 20, height: 20, color: colors.primary }} />
        <Text style={{ flex: 1, fontSize: 12, lineHeight: 17, color: colors.text }}>{t.auth.guest}</Text>
      </View>

      <Text style={{ fontFamily: FONTS.brand, fontSize: 10.5, color: colors.textMuted, textAlign: "center", marginTop: 16, lineHeight: 15 }}>
        {t.auth.legal}
      </Text>
    </View>
  );
}
