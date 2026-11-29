/**
 * Types of the app, mirroring what the API returns (and what the screens show while the backend
 * integration is pending). No logic here: models describe data, services fetch it, view-models shape it.
 */
export type DocumentKind = "pdf" | "image" | "slides";
export type DocumentStatus = "ready" | "processing" | "failed";

export interface Space {
  id: string;
  name: string;
  description: string;
  documentCount: number;
  icon: "contract" | "people" | "project";
}

export interface DocumentItem {
  id: string;
  spaceId: string;
  title: string;
  kind: DocumentKind;
  sizeLabel: string;
  updatedLabel: string;
  status: DocumentStatus;
  /** Downloaded for offline reading. */
  offline: boolean;
  /** Groups the document is shared with, shown on the detail screen. */
  audience: string;
}

export interface ChatMessage {
  id: string;
  from: "user" | "assistant";
  text: string;
  /** Assistant answers cite documents; the chat shows them as source chips (visual only). */
  sources?: string[];
  at: string;
  /** Queued while offline. */
  pending?: boolean;
}

export interface Chat {
  id: string;
  title: string;
  preview: string;
  whenLabel: string;
  unread: boolean;
  messages: ChatMessage[];
}

export interface SavedAnswer {
  id: string;
  question: string;
  answer: string;
  savedLabel: string;
  chatTitle: string;
}

export interface UserSummary {
  fullName: string;
  email: string;
  roleLabelKey: "member" | "guest" | "contributor" | "manager";
  workspaceName: string;
  groupName: string;
}

export interface DeviceSummary {
  name: string;
  platform: string;
  lastUsedLabel: string;
  current: boolean;
}

export interface SyncSummary {
  pendingQuestions: number;
  offlineDocuments: number;
  lastSyncLabel: string;
}

/** The four visual states every list has, switchable from the demo bar while the backend is absent. */
export type ScreenState = "default" | "empty" | "loading" | "error";
