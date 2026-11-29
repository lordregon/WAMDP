import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";

const WORDMARK = require("../../../assets/brand/orvia-wordmark.png");
const MARK = require("../../../assets/brand/orvia-mark.png");

/**
 * The Orvia logo, taken from the web portal (`web/public/assets/images/logo.png`).
 * `OrviaWordmark` is the full lockup (mark + name), `OrviaMark` the bubble alone for small places.
 */
export function OrviaWordmark({ width = 190 }: { width?: number }) {
  return (
    <Image
      source={WORDMARK}
      style={{ width, height: (width * 275) / 515 }}
      contentFit="contain"
      accessibilityLabel="Orvia"
    />
  );
}

export function OrviaMark({ size = 40, rounded = false }: { size?: number; rounded?: boolean }) {
  return (
    <View
      style={[
        styles.mark,
        { width: size, height: size },
        rounded && { borderRadius: size / 2, overflow: "hidden" },
      ]}
    >
      <Image source={MARK} style={{ width: size, height: size }} contentFit="contain" accessibilityLabel="Orvia" />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: "center", justifyContent: "center" },
});
