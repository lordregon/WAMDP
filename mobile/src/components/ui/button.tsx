import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";

import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";
import { Icon } from "@/components/icon";
import type { LucideIcon } from "lucide-react-native";

type Variant = "primary" | "secondary" | "ghost" | "danger";

/**
 * The button of the app (#131): one component, four variants, so every screen looks the same.
 * Visual only — `onPress` is wired by the screens that own the action.
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled,
  style,
  fullWidth = true,
}: {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: LucideIcon;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();

  const background =
    variant === "primary"
      ? colors.primary
      : variant === "danger"
        ? colors.danger
        : variant === "secondary"
          ? colors.cardMuted
          : "transparent";
  const foreground =
    variant === "primary" || variant === "danger"
      ? "#FFFFFF"
      : variant === "secondary"
        ? colors.text
        : colors.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: background,
          borderColor: variant === "ghost" ? colors.border : background,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          alignSelf: fullWidth ? "stretch" : "flex-start",
          paddingHorizontal: fullWidth ? 16 : 14,
        },
        style,
      ]}
    >
      {icon ? <Icon icon={icon} style={{ width: 18, height: 18, color: foreground }} /> : null}
      <Text style={[styles.label, { color: foreground }]} numberOfLines={1}>
        {label || t.common.soon}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  label: { fontFamily: FONTS.brand, fontSize: 15 },
});
