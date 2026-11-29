import {
  ChatProvider,
  type ChatContextValue,
  Conversation,
  ConversationEmptyState,
  ConversationScrollButton,
  Message,
  MessageResponse,
  PromptInput,
  PromptInputAction,
  PromptInputBody,
  PromptInputSubmit,
  PromptInputTextarea,
  StreamingMessage,
  type ChatMessage,
} from "@/components/chat";
import { Icon } from "@/components/icon";
import { MainHeader } from "@/components/main-header";
import { PermissionGate } from "@/components/permission-gate";
import { useI18n } from "@/i18n";
import {
  useAiChatViewModel,
  useChatPermissionsViewModel,
  useMockChatViewModel,
} from "@/view-models";
import { Link } from "expo-router";
import { Plus } from "lucide-react-native";
import { useCallback } from "react";

function ChatScreenContent({
  chat,
  canAccessAttachments,
}: {
  chat: ChatContextValue;
  canAccessAttachments: boolean;
}) {
  const { isGenerating, streamingStore } = chat;
  const { translations } = useI18n();

  const renderMessage = useCallback(
    ({ item }: { item: ChatMessage }) => {
      if (item.role === "user") {
        return <Message from="user">{item.content}</Message>;
      }

      const isStreaming = isGenerating && item.content === "";
      return (
        <Message from="assistant">
          {isStreaming ? (
            <StreamingMessage store={streamingStore} />
          ) : (
            <MessageResponse>{item.content}</MessageResponse>
          )}
        </Message>
      );
    },
    [isGenerating, streamingStore],
  );

  return (
    <>
      <ChatProvider value={chat}>
        <Conversation
          renderMessage={renderMessage}
          emptyState={
            <ConversationEmptyState
              title={translations.chat.emptyTitle}
              description={translations.chat.emptySubtitle}
            />
          }
        >
          <ConversationScrollButton />
          <PromptInput>
            <PermissionGate when={canAccessAttachments}>
              <Link href="/attachments" asChild>
                <PromptInputAction>
                  <Icon icon={Plus} className="w-5 h-5 text-muted-foreground" />
                </PromptInputAction>
              </Link>
            </PermissionGate>
            <PromptInputBody>
              <PromptInputTextarea
                placeholder={translations.chat.inputPlaceholder}
              />
              <PromptInputSubmit />
            </PromptInputBody>
          </PromptInput>
        </Conversation>
      </ChatProvider>
      <MainHeader />
    </>
  );
}

function MockChatContent({ canAccessAttachments }: { canAccessAttachments: boolean }) {
  const chat = useMockChatViewModel();
  return (
    <ChatScreenContent
      chat={chat}
      canAccessAttachments={canAccessAttachments}
    />
  );
}

function AiChatContent({ canAccessAttachments }: { canAccessAttachments: boolean }) {
  const chat = useAiChatViewModel();
  return (
    <ChatScreenContent
      chat={chat}
      canAccessAttachments={canAccessAttachments}
    />
  );
}

export function ChatView() {
  const { isMockMode, canAccessAttachments } = useChatPermissionsViewModel();
  return isMockMode ? (
    <MockChatContent canAccessAttachments={canAccessAttachments} />
  ) : (
    <AiChatContent canAccessAttachments={canAccessAttachments} />
  );
}
