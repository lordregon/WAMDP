export interface ChatMessageItem {
  id: string;
  conversationId?: string;
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
}

export interface ChatSummary {
  id: string;
  title: string;
  daysAgo: number;
  starred: boolean;
  spaceId?: string | null;
  updatedAt?: string;
}

export type ChatFilter = "all" | "starred";
