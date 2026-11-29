import { ImportView } from "@/views/import/import-view";

/** Import tab: only visible for staff with the document-management permission. */
export default function ImportTab() {
  return <ImportView />;
}
