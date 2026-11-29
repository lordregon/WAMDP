import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/theme/theme-provider";
import { FONTS } from "@/theme/fonts";

/**
 * The frame of every screen (#131): the Orvia title, an optional subtitle and a scrollable body, with
 * the safe areas handled once. Screens only describe their content.
 */
export function Screen({
  title,
  subtitle,
  children,
  scrollable = true,
  right,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  scrollable?: boolean;
  right?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const header = (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 12, flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: FONTS.brand, fontSize: 27, color: colors.text }}>{title}</Text>
        {subtitle ? (
          <Text style={{ fontSize: 13, color: colors.textMuted, marginTop: 3, lineHeight: 18 }}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {header}
      {scrollable ? (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 28, gap: 8 }}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingHorizontal: 20 }}>{children}</View>
      )}
    </View>
  );
}
