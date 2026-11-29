import { useState } from "react";

/** The three steps the processing screen shows, with the demo status of each. */
export interface ProcessingStep {
  key: "upload" | "extract" | "index";
  status: "done" | "running" | "pending";
}

/**
 * View-model of the import screen (#131), for staff with `documents:manage`: the picked file (visual
 * only) and the processing steps. No upload happens yet — the file picker and the API come later.
 */
export function useImportViewModel() {
  const [fileName, setFileName] = useState<string | null>(null);

  const pickFile = () => setFileName("Contrat-de-service-2026.pdf");

  const steps: ProcessingStep[] = [
    { key: "upload", status: fileName ? "done" : "pending" },
    { key: "extract", status: fileName ? "running" : "pending" },
    { key: "index", status: "pending" },
  ];

  const canStart = fileName !== null;

  return { fileName, pickFile, steps, canStart };
}
