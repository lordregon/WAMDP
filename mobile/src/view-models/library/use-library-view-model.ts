import { useMemo, useState } from "react";

import { DEMO_DOCUMENTS, DEMO_SPACES } from "@/demo/demo-data";
import type { DocumentItem, ScreenState, Space } from "@/models";

/**
 * View-models of the library (#131): the spaces of the workspace, the documents of a space and one
 * document. All three read the demo data; the API calls arrive with the documents issue.
 */
export function useSpacesViewModel() {
  const [state, setState] = useState<ScreenState>("default");
  const spaces = useMemo<Space[]>(() => (state === "empty" ? [] : DEMO_SPACES), [state]);
  return { spaces, state, setState };
}

export function useSpaceDocumentsViewModel(spaceId: string) {
  const [state, setState] = useState<ScreenState>("default");
  const space = useMemo<Space | undefined>(() => DEMO_SPACES.find((item) => item.id === spaceId), [spaceId]);
  const documents = useMemo<DocumentItem[]>(
    () => (state === "empty" ? [] : DEMO_DOCUMENTS.filter((document) => document.spaceId === spaceId)),
    [spaceId, state]
  );
  return { space, documents, state, setState };
}

export function useDocumentViewModel(documentId: string) {
  const document = useMemo<DocumentItem | undefined>(
    () => DEMO_DOCUMENTS.find((item) => item.id === documentId),
    [documentId]
  );
  const space = useMemo<Space | undefined>(
    () => DEMO_SPACES.find((item) => item.id === document?.spaceId),
    [document]
  );
  return { document, space };
}
