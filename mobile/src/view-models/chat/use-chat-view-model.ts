import { useMemo, useState } from "react";

import { DEMO_CHATS } from "@/demo/demo-data";
import type { Chat, ChatMessage } from "@/models";

/**
 * View-model of the history drawer (#131): the previous conversations grouped by day, and the shortcuts
 * the drawer offers. No fetching yet — TODO(#132): read the conversations through the API/sync services.
 */
export function useChatHistoryViewModel() {
  const sections = useMemo(() => {
    const groups = new Map<string, Chat[]>();
    for (const chat of DEMO_CHATS) {
      groups.set(chat.whenLabel, [...(groups.get(chat.whenLabel) ?? []), chat]);
    }
    return [...groups.entries()];
  }, []);

  return { sections };
}

/** View-model of one conversation: the thread and the composer of the demo question. */
export function useChatThreadViewModel(chatId: string) {
  const chat = useMemo<Chat | undefined>(() => DEMO_CHATS.find((item) => item.id === chatId) ?? DEMO_CHATS[0], [chatId]);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>(chat?.messages ?? []);

  /** Adds the question as a pending message: the real send is the streaming issue's job. */
  const send = () => {
    const text = question.trim();
    if (!text) return;
    setMessages((current) => [
      ...current,
      { id: `local-${current.length + 1}`, from: "user", text, at: "maintenant", pending: true },
    ]);
    setQuestion("");
  };

  return { chat, messages, question, setQuestion, send };
}
