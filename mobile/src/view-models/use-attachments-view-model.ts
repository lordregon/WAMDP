import * as ImagePicker from "expo-image-picker";
import { useCallback, useState } from "react";
import { useAppSession } from "./app-session-context";

export function useAttachmentsViewModel() {
  const { isAuthenticated, canImportDocuments } = useAppSession();
  const [research, setResearch] = useState(false);
  const [webSearch, setWebSearch] = useState(true);

  const openCamera = useCallback(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return;
    await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
    });
  }, []);

  const openPhotos = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
    });
  }, []);

  return {
    research,
    setResearch,
    webSearch,
    setWebSearch,
    // Keep all template attachment buttons visible until #132 authentication is active.
    canImportFiles: !isAuthenticated || canImportDocuments,
    openCamera,
    openPhotos,
  };
}
