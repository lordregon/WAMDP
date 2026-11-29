import { useMemo, useState } from "react";

import { DEMO_SAVED } from "@/demo/demo-data";
import type { SavedAnswer, ScreenState } from "@/models";

/** View-model of the saved answers (#131): the list and the removal of one, visually. */
export function useSavedViewModel() {
  const [state, setState] = useState<ScreenState>("default");
  const [removed, setRemoved] = useState<string[]>([]);

  const answers = useMemo<SavedAnswer[]>(
    () => (state === "empty" ? [] : DEMO_SAVED.filter((answer) => !removed.includes(answer.id))),
    [state, removed]
  );

  const remove = (id: string) => setRemoved((current) => [...current, id]);

  return { answers, remove, state, setState };
}
