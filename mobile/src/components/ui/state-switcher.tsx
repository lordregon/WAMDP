import { Pressable, Text, View } from "react-native";

import { useI18n } from "@/i18n";
import { useTheme } from "@/theme/theme-provider";
import type { ScreenState } from "@/models";

const VALUES: ScreenState[] = ["default", "empty", "loading", "error"];

/**
 * The demo bar at the bottom of each list screen (#131): switches between the normal, empty, loading and
 * error layouts so all four can be reviewed without a backend. Removed with the data integration.
 */
export function StateSwitcher({ value, onChange }: { value: ScreenState; onChange: (state: ScreenState) => void }) {
  const { colors } = useTheme();
  const { t } = useI18n();

  return (
    <View style={{ marginTop: 16 }}>
      <Text style={{ fontSize: 10, letterSpacing: 0.8, textTransform: "uppercase", color: colors.textMuted, marginBottom: 6 }}>
        {t.states.label} · {t.common.demo}
      </Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {VALUES.map((state) => {
          const active = state === value;
          return (
            <Pressable
              key={state}
              onPress={() => onChange(state)}
              style={{
                flex: 1,
                paddingVertical: 7,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: active ? colors.primary : colors.border,
                backgroundColor: active ? colors.primarySoft : "transparent",
                alignItems: "center",
              }}
            >
              <Text style={{ fontSize: 11, color: active ? colors.primary : colors.textMuted, fontWeight: active ? "600" : "400" }}>
                {t.states[state]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
