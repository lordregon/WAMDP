import { Text, View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";
import { RADIUS } from "@/theme/tokens";

/** A rounded card, the container of everything in the app (document row, chat card, settings block). */
export function Card({
  children,
  style,
  padded = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.card,
          borderRadius: RADIUS.lg,
          borderWidth: 1,
          borderColor: colors.border,
          padding: padded ? 16 : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** A small section title above a group of cards. */
export function SectionTitle({ children, trailing }: { children: string; trailing?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
      <Text style={{ fontFamily: FONTS.brand, fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase", color: colors.textMuted }}>
        {children}
      </Text>
      {trailing ? <Text style={{ fontSize: 12, color: colors.primary }}>{trailing}</Text> : null}
    </View>
  );
}
