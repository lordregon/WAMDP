import type { ChatMessageItem, ChatSummary } from "@/models/chat";
import { localStorage } from "./storage";

const SEED_CHATS: ChatSummary[] = [
  { id: "1", title: "Expo Job offer", daysAgo: 5, starred: false },
  {
    id: "2",
    title: "Existing tools for iOS app tech stack detection",
    daysAgo: 5,
    starred: false,
  },
  {
    id: "3",
    title: "Headless iOS simulator gateway for concurrent testing",
    daysAgo: 7,
    starred: false,
  },
  { id: "4", title: "Top three.js projects", daysAgo: 7, starred: true },
  { id: "5", title: "Austin magician review", daysAgo: 7, starred: false },
  {
    id: "6",
    title: "Expo agent GitHub bot description",
    daysAgo: 14,
    starred: false,
  },
  {
    id: "7",
    title: "Building an iMessage bot with Claude",
    daysAgo: 14,
    starred: true,
  },
  {
    id: "8",
    title: "Conditional HMR disabling in web frameworks",
    daysAgo: 14,
    starred: false,
  },
  {
    id: "10",
    title: "Optimizing parallel git config queries",
    daysAgo: 14,
    starred: false,
  },
  {
    id: "11",
    title: "Choosing between Tailwind and StyleX",
    daysAgo: 21,
    starred: false,
  },
  {
    id: "12",
    title: "Structuring messages and timelines",
    daysAgo: 28,
    starred: false,
  },
  {
    id: "13",
    title: "SVG morphing animation between shapes",
    daysAgo: 28,
    starred: false,
  },
  {
    id: "14",
    title: "Expo navigation patterns",
    daysAgo: 30,
    starred: false,
  },
  {
    id: "15",
    title: "Debugging Expo CLI",
    daysAgo: 35,
    starred: false,
  },
];

const MOCK_RESPONSES = [
  "That's a great question! Here's what I think:\n\nThe key insight is that **simplicity** often beats complexity. When you break down the problem into smaller pieces, the solution becomes much clearer.\n\n```javascript\nconst answer = problems\n  .map(simplify)\n  .reduce(combine, []);\n```\n\nHope that helps!",
  "I'd be happy to help with that. Let me walk you through it step by step:\n\n1. **First**, identify the core requirements\n2. **Then**, design the interface\n3. **Finally**, implement and test\n\nThe most important thing is to start simple and iterate. You can always add more features later.",
  "Interesting! Here's a quick overview:\n\n> The best code is the code you don't have to write.\n\nThat said, when you *do* need to write code, keep these principles in mind:\n\n- **Readability** over cleverness\n- **Composition** over inheritance\n- **Explicit** over implicit\n\nLet me know if you want me to dive deeper into any of these!",
  "Sure thing! Here's a concise answer:\n\nThe approach I'd recommend is to use a **streaming architecture** where data flows through the system in real-time. This gives you:\n\n- Lower latency\n- Better resource utilization\n- Simpler error handling\n\n```python\nasync for chunk in stream:\n    process(chunk)\n```\n\nWant me to elaborate on any part?",
];

type ChatsListener = (chats: ChatSummary[]) => void;
const chatsListeners = new Set<ChatsListener>();

export const chatService = {
  subscribe(listener: ChatsListener): () => void {
    chatsListeners.add(listener);
    return () => {
      chatsListeners.delete(listener);
    };
  },

  async listChats(): Promise<ChatSummary[]> {
    const cached = await localStorage.getCachedConversations();
    if (cached.length > 0) {
      return cached;
    }
    await localStorage.saveCachedConversations(SEED_CHATS);
    return SEED_CHATS;
  },

  async saveChats(chats: ChatSummary[]): Promise<void> {
    await localStorage.saveCachedConversations(chats);
    for (const listener of chatsListeners) {
      listener(chats);
    }
  },

  async getCachedMessages(conversationId: string): Promise<ChatMessageItem[]> {
    return localStorage.getCachedMessages(conversationId);
  },

  async saveCachedMessages(conversationId: string, messages: ChatMessageItem[]): Promise<void> {
    await localStorage.saveCachedMessages(conversationId, messages);
  },

  getMockResponse(index: number): string {
    return MOCK_RESPONSES[index % MOCK_RESPONSES.length];
  },

  async streamMockResponse(
    text: string,
    onToken: (token: string) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const words = text.split(/(?<=\s)/);
    for (const word of words) {
      if (signal?.aborted) return;
      await new Promise((resolve) => setTimeout(resolve, 30 + Math.random() * 40));
      onToken(word);
    }
  },
};
