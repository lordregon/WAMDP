import { useI18n } from "@/i18n";
import type { ChatSummary } from "@/models/chat";
import { chatService } from "@/services";
import { useEffect, useState } from "react";
import { useAppSession } from "./app-session-context";

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EB";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function useDrawerViewModel() {
  const { user, signOut } = useAppSession();
  const { translations } = useI18n();
  const [chats, setChats] = useState<ChatSummary[]>([]);

  useEffect(() => {
    let active = true;
    chatService
      .listChats()
      .then((list) => {
        if (active) setChats(list);
      })
      .catch(() => {});
    const unsubscribe = chatService.subscribe((updated) => {
      if (active) setChats(updated);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const userDisplayName = user?.fullName ?? translations.profile.defaultFullName;
  const userInitials = user?.fullName
    ? computeInitials(user.fullName)
    : translations.profile.defaultInitials;

  return {
    chats,
    activeChatId: chats[0]?.id ?? "1",
    userDisplayName,
    userInitials,
    signOut,
  };
}
