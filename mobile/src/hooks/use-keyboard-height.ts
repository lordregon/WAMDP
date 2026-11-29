import { useEffect, useState } from "react";
import { Keyboard, Platform, type KeyboardEvent } from "react-native";

/**
 * Height of the software keyboard, in pixels, or `0` when it is closed (#131).
 *
 * The app runs edge-to-edge on Android, so the system no longer resizes the window when the keyboard
 * opens: without this, the composer of the assistant ends up *behind* the keyboard. The screens add this
 * height as bottom padding, which lifts the composer and shrinks the conversation above it.
 *
 * iOS reports the frame before the animation (`keyboardWillShow`), Android only once it is up
 * (`keyboardDidShow`), so each platform is listened to with its own event.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const onShow = (event: KeyboardEvent) => setHeight(event.endCoordinates.height);
    const onHide = () => setHeight(0);

    const show = Keyboard.addListener(showEvent, onShow);
    const hide = Keyboard.addListener(hideEvent, onHide);

    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return height;
}
