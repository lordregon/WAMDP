import { useI18n } from "@/i18n";
import { useCallback, useState } from "react";
import { useAppSession } from "./app-session-context";

export function useProfileViewModel() {
  const { user } = useAppSession();
  const { translations } = useI18n();

  const [fullNameDraft, setFullNameDraft] = useState<string | null>(null);
  const [nicknameDraft, setNicknameDraft] = useState<string | null>(null);
  const [preferencesDraft, setPreferencesDraft] = useState<string | null>(null);

  const fullName =
    fullNameDraft ?? user?.fullName ?? translations.profile.defaultFullName;
  const nickname =
    nicknameDraft ??
    (user?.fullName
      ? user.fullName.split(" ")[0] || user.fullName
      : translations.profile.defaultNickname);
  const preferences =
    preferencesDraft ?? translations.profile.defaultPreferences;

  const updateProfile = useCallback(() => {}, []);
  const savePreferences = useCallback(() => {}, []);
  const deleteAccount = useCallback(() => {}, []);

  return {
    fullName,
    setFullName: setFullNameDraft,
    nickname,
    setNickname: setNicknameDraft,
    preferences,
    setPreferences: setPreferencesDraft,
    updateProfile,
    savePreferences,
    deleteAccount,
  };
}
