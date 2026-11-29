import type { ChatFilter, ChatSummary } from "@/models/chat";
import { chatService } from "@/services";
import { useCallback, useEffect, useMemo, useState } from "react";

export function useChatsViewModel() {
  const [search, setSearch] = useState("");
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [filter, setFilter] = useState<ChatFilter>("all");

  useEffect(() => {
    let active = true;
    chatService
      .listChats()
      .then((list) => {
        if (active) setChats(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filteredChats = useMemo(() => {
    let results = chats;
    if (filter === "starred") {
      results = results.filter((c) => c.starred);
    }
    if (search) {
      const q = search.toLowerCase();
      results = results.filter((c) => c.title.toLowerCase().includes(q));
    }
    return results;
  }, [search, chats, filter]);

  const renameChat = useCallback((chatId: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    setChats((prev) => {
      const next = prev.map((c) => (c.id === chatId ? { ...c, title: trimmed } : c));
      void chatService.saveChats(next);
      return next;
    });
  }, []);

  const deleteChat = useCallback((chatId: string) => {
    setChats((prev) => {
      const next = prev.filter((c) => c.id !== chatId);
      void chatService.saveChats(next);
      return next;
    });
  }, []);

  const toggleStar = useCallback((chatId: string) => {
    setChats((prev) => {
      const next = prev.map((c) =>
        c.id === chatId ? { ...c, starred: !c.starred } : c,
      );
      void chatService.saveChats(next);
      return next;
    });
  }, []);

  return {
    chats: filteredChats,
    search,
    setSearch,
    filter,
    setFilter,
    renameChat,
    deleteChat,
    toggleStar,
  };
}
