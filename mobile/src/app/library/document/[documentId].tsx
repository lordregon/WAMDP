import { useLocalSearchParams } from "expo-router";

import { DocumentView } from "@/views/library/document-view";

/** One document, pushed over the tabs. */
export default function DocumentRoute() {
  const { documentId } = useLocalSearchParams<{ documentId: string }>();
  return <DocumentView documentId={documentId ?? "doc-1"} />;
}
