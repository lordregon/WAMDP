import { useCallback } from "react";
import { useModel } from "./model-context";

export function useModelPickerViewModel() {
  const { extendedThinking, setExtendedThinking } = useModel();

  const onAddToProject = useCallback(() => {}, []);
  const onStar = useCallback(() => {}, []);
  const onRename = useCallback(() => {}, []);
  const onDelete = useCallback(() => {}, []);

  return {
    extendedThinking,
    setExtendedThinking,
    onAddToProject,
    onStar,
    onRename,
    onDelete,
  };
}
