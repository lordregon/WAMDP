import { SplashScreen, Stack } from "expo-router";
import { useFonts } from "expo-font";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, SafeAreaListener } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Uniwind } from "uniwind";

import "@/global.css";
import { AppProviders } from "@/providers/app-providers";

SplashScreen.preventAutoHideAsync();

/**
 * Root of the app (#131): the fonts, the providers and the stacks.
 *
 * The fonts are Glacial Indifference, the family of the web portal. The navigation is one stack that
 * holds the sign-in screen and the tabs; the detail screens (a conversation, a space, a document) push
 * on top of the tabs.
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    "Glacial-Regular": require("../../assets/fonts/Glacial-Regular.otf"),
    "Glacial-Bold": require("../../assets/fonts/Glacial-Bold.otf"),
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SafeAreaListener onChange={({ insets }) => Uniwind.updateInsets(insets)}>
          <AppProviders>
            <StatusBar style="auto" />
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="(auth)/login" options={{ animation: "none" }} />
              <Stack.Screen name="(tabs)" options={{ animation: "none" }} />
              <Stack.Screen name="chat/[id]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="library/[spaceId]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="library/document/[documentId]" options={{ animation: "slide_from_right" }} />
            </Stack>
          </AppProviders>
        </SafeAreaListener>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
