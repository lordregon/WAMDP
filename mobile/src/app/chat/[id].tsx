import { useLocalSearchParams } from "expo-router";

import { ChatThreadView } from "@/views/chat/chat-thread-view";

/** One conversation, pushed over the tabs. */
export default function ChatThreadRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatThreadView chatId={id ?? "chat-1"} />;
}
