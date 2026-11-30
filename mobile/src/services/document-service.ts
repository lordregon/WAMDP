import type {
  PickedPdf,
  UploadedDocument,
  UploadPdfMetadata,
} from "@/models/document";
import { apiClient, type UploadProgress } from "./api";

function buildUploadForm(pdf: PickedPdf, metadata: UploadPdfMetadata): FormData {
  const form = new FormData();
  if (pdf.file) {
    // Web: send the browser File itself.
    form.append("file", pdf.file, pdf.name);
  } else {
    // React Native: FormData reads the file from its uri.
    form.append("file", {
      uri: pdf.uri,
      name: pdf.name,
      type: pdf.mimeType,
    } as unknown as Blob);
  }
  if (metadata.title) form.append("title", metadata.title);
  if (metadata.author) form.append("author", metadata.author);
  if (metadata.tags?.length) form.append("tags", metadata.tags.join(","));
  return form;
}

export const documentService = {
  /**
   * Uploads one PDF into a space (`POST /documents/spaces/:spaceId/upload`,
   * `documents:manage`). Errors 400/403/409/413 carry the API message.
   */
  async uploadPdf(
    spaceId: string,
    pdf: PickedPdf,
    options: {
      metadata?: UploadPdfMetadata;
      onProgress?: (progress: UploadProgress) => void;
      signal?: AbortSignal;
    } = {},
  ): Promise<UploadedDocument> {
    return apiClient.upload<UploadedDocument>(
      `/documents/spaces/${encodeURIComponent(spaceId)}/upload`,
      buildUploadForm(pdf, options.metadata ?? {}),
      { onProgress: options.onProgress, signal: options.signal },
    );
  },
};
