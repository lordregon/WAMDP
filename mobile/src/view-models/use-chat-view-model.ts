import { createStreamingStore, type ChatContextValue, type ChatMessage } from "@/components/chat";
import { isMockAiEnabled } from "@/config/env";
import { useI18n } from "@/i18n";
import { chatService } from "@/services";
import { useChat } from "@ai-sdk/react";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppSession } from "./app-session-context";

const STREAMING_THROTTLE_MS = 32;

function getTextFromParts(parts: { type: string; text?: string }[]): string {
  return parts
    .filter((p) => p.type === "text" && p.text)
    .map((p) => p.text)
    .join("");
}

export function useChatPermissionsViewModel() {
  const { isAuthenticated, canImportDocuments, canSendMessages } = useAppSession();
  return {
    isMockMode: isMockAiEnabled(),
    // Preserve template "+" attachment trigger until #132 authentication is wired.
    canAccessAttachments: !isAuthenticated || canImportDocuments,
    canSendMessages: !isAuthenticated || canSendMessages,
  };
}

export function useAiChatViewModel(): ChatContextValue {
  const [input, setInput] = useState("");
  const streamingStore = useMemo(() => createStreamingStore(), []);
  const prevStreamingTextRef = useRef("");

  const { messages: uiMessages, sendMessage, status, error } = useChat();
  const isStreaming = status === "streaming";

  const messages: ChatMessage[] = useMemo(() => {
    return uiMessages.map((m) => ({
      id: m.id,
      role: m.role as "user" | "assistant",
      content:
        isStreaming &&
        m.role === "assistant" &&
        m === uiMessages[uiMessages.length - 1]
          ? ""
          : getTextFromParts(m.parts as { type: string; text?: string }[]),
    }));
  }, [uiMessages, isStreaming]);

  useEffect(() => {
    if (!isStreaming) {
      if (prevStreamingTextRef.current) {
        prevStreamingTextRef.current = "";
        streamingStore.set("");
      }
      return;
    }
    const lastMessage = uiMessages[uiMessages.length - 1];
    if (lastMessage?.role === "assistant") {
      const text = getTextFromParts(
        lastMessage.parts as { type: string; text?: string }[],
      );
      if (text !== prevStreamingTextRef.current) {
        prevStreamingTextRef.current = text;
        streamingStore.set(text);
      }
    }
  }, [uiMessages, isStreaming, streamingStore]);

  const onSend = useCallback(() => {
    if (!input.trim() || isStreaming) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    sendMessage({ text: input });
    setInput("");
  }, [input, isStreaming, sendMessage]);

  return {
    messages,
    input,
    setInput,
    isGenerating: isStreaming,
    onSend,
    streamingStore,
    error: error ?? null,
  };
}

export function useMockChatViewModel(): ChatContextValue {
  const { translations } = useI18n();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const streamingStore = useMemo(() => createStreamingStore(), []);
  const streamingRef = useRef("");
  const throttleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mockIndexRef = useRef(0);

  const onSend = useCallback(async () => {
    if (!input.trim() || isGenerating) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
    };

    const assistantMessage: ChatMessage = {
      id: (Date.now() + 1).toString(),
      role: "assistant",
      content: "",
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInput("");
    setIsGenerating(true);

    streamingRef.current = "";
    streamingStore.set("");

    try {
      const mockText = chatService.getMockResponse(mockIndexRef.current);
      mockIndexRef.current++;

      await chatService.streamMockResponse(mockText, (token) => {
        streamingRef.current += token;
        if (!throttleRef.current) {
          throttleRef.current = setTimeout(() => {
            streamingStore.set(streamingRef.current);
            throttleRef.current = null;
          }, STREAMING_THROTTLE_MS);
        }
      });
    } catch {
      streamingRef.current = translations.chat.errorGeneration;
    } finally {
      if (throttleRef.current) {
        clearTimeout(throttleRef.current);
        throttleRef.current = null;
      }
      const finalContent = streamingRef.current;
      setMessages((prev) => {
        const updated = [...prev];
        const lastIdx = updated.length - 1;
        if (lastIdx >= 0) {
          updated[lastIdx] = { ...updated[lastIdx], content: finalContent };
        }
        return updated;
      });
      streamingRef.current = "";
      streamingStore.set("");
      setIsGenerating(false);

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [input, isGenerating, streamingStore, translations.chat.errorGeneration]);

  return {
    messages,
    input,
    setInput,
    isGenerating,
    onSend,
    streamingStore,
  };
}
