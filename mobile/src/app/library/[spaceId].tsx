import { useLocalSearchParams } from "expo-router";

import { SpaceDocumentsView } from "@/views/library/space-documents-view";

/** The documents of one space, pushed over the tabs. */
export default function SpaceDocumentsRoute() {
  const { spaceId } = useLocalSearchParams<{ spaceId: string }>();
  return <SpaceDocumentsView spaceId={spaceId ?? "space-cours"} />;
}
