import { MAX_PDF_UPLOAD_BYTES, type PickedPdf } from "@/models/document";
import type { Space } from "@/models/space";
import { ApiError, documentService } from "@/services";
import { PERMISSIONS } from "@/utils/permissions";
import * as DocumentPicker from "expo-document-picker";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAppSession } from "./app-session-context";

export type PdfImportErrorKind =
  | "notPdf"
  | "tooLarge"
  | "network"
  | "unauthenticated"
  | "api"
  | "generic";

export type PdfImportState =
  | { status: "idle" }
  | { status: "picking"; spaceId: string }
  | { status: "uploading"; spaceId: string; fileName: string; percent: number }
  | { status: "success"; spaceId: string; fileName: string }
  | {
      status: "error";
      spaceId: string;
      fileName?: string;
      kind: PdfImportErrorKind;
      /** Message returned by the API (400/403/409/413), shown as is. */
      message?: string;
    };

const IDLE: PdfImportState = { status: "idle" };

function isPdf(asset: DocumentPicker.DocumentPickerAsset): boolean {
  return asset.mimeType === "application/pdf" || /\.pdf$/i.test(asset.name);
}

function toPickedPdf(asset: DocumentPicker.DocumentPickerAsset): PickedPdf {
  return {
    uri: asset.uri,
    name: asset.name,
    mimeType: "application/pdf",
    size: asset.size,
    file: asset.file,
  };
}

function classifyError(err: unknown): { kind: PdfImportErrorKind; message?: string } {
  if (err instanceof ApiError) {
    if (err.isNetworkError) return { kind: "network" };
    if (err.status === 401) return { kind: "unauthenticated" };
    if (err.status >= 400 && err.status < 500) return { kind: "api", message: err.message };
  }
  return { kind: "generic" };
}

/**
 * Imports one PDF from the device (file picker) into a chosen space (§4.1).
 * The import action is only offered to users with `documents:manage`; the API
 * still enforces permission and school scope and its message is shown on 403.
 */
export function usePdfImportViewModel() {
  const { isAuthenticated, hasPermission } = useAppSession();
  const canImport = isAuthenticated && hasPermission(PERMISSIONS.DOCUMENTS_MANAGE);

  const [state, setState] = useState<PdfImportState>(IDLE);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef<{ space: Space; pdf: PickedPdf } | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const upload = useCallback(async (space: Space, pdf: PickedPdf) => {
    const controller = new AbortController();
    abortRef.current = controller;
    lastRef.current = { space, pdf };
    setState({ status: "uploading", spaceId: space.id, fileName: pdf.name, percent: 0 });
    try {
      await documentService.uploadPdf(space.id, pdf, {
        signal: controller.signal,
        onProgress: ({ loaded, total }) => {
          const percent = Math.min(100, Math.round((loaded / total) * 100));
          setState((s) =>
            s.status === "uploading" && s.percent !== percent ? { ...s, percent } : s,
          );
        },
      });
      setState({ status: "success", spaceId: space.id, fileName: pdf.name });
    } catch (err) {
      if (err instanceof ApiError && err.code === "ABORTED") {
        setState(IDLE);
      } else {
        setState({
          status: "error",
          spaceId: space.id,
          fileName: pdf.name,
          ...classifyError(err),
        });
      }
    } finally {
      busyRef.current = false;
      abortRef.current = null;
    }
  }, []);

  const importInto = useCallback(
    async (space: Space) => {
      if (!canImport || busyRef.current) return;
      busyRef.current = true;
      lastRef.current = null;
      setState({ status: "picking", spaceId: space.id });

      let result: DocumentPicker.DocumentPickerResult;
      try {
        result = await DocumentPicker.getDocumentAsync({
          type: "application/pdf",
          multiple: false,
          copyToCacheDirectory: true,
        });
      } catch {
        busyRef.current = false;
        setState({ status: "error", spaceId: space.id, kind: "generic" });
        return;
      }

      const asset = result.canceled ? null : result.assets[0];
      if (!asset) {
        busyRef.current = false;
        setState(IDLE);
        return;
      }
      if (!isPdf(asset)) {
        busyRef.current = false;
        setState({ status: "error", spaceId: space.id, fileName: asset.name, kind: "notPdf" });
        return;
      }
      if (asset.size !== undefined && asset.size > MAX_PDF_UPLOAD_BYTES) {
        busyRef.current = false;
        setState({ status: "error", spaceId: space.id, fileName: asset.name, kind: "tooLarge" });
        return;
      }
      await upload(space, toPickedPdf(asset));
    },
    [canImport, upload],
  );

  const retry = useCallback(async () => {
    const last = lastRef.current;
    if (!last || busyRef.current) return;
    busyRef.current = true;
    await upload(last.space, last.pdf);
  }, [upload]);

  const cancel = useCallback(() => abortRef.current?.abort(), []);
  const dismiss = useCallback(() => {
    if (!busyRef.current) setState(IDLE);
  }, []);

  return {
    canImport,
    state,
    isBusy: state.status === "picking" || state.status === "uploading",
    canRetry:
      state.status === "error" &&
      state.fileName !== undefined &&
      state.kind !== "notPdf" &&
      state.kind !== "tooLarge",
    importInto,
    retry,
    cancel,
    dismiss,
  };
}
