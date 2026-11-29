import { useMemo, useState } from "react";

import { DEMO_CHATS } from "@/demo/demo-data";
import type { Chat, ChatMessage, ScreenState } from "@/models";

/**
 * View-model of the conversation list (#131). It exposes the data the view renders and nothing else:
 * the screens keep `useChatListViewModel().chats` and the state switcher.
 * TODO(#132): replace the demo array with a call through the API/sync services.
 */
export function useChatListViewModel() {
  const [state, setState] = useState<ScreenState>("default");

  const chats = useMemo<Chat[]>(() => (state === "empty" ? [] : DEMO_CHATS), [state]);

  return { chats, state, setState };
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
