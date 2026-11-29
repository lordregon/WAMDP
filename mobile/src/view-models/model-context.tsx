import type { AiModel } from "@/models/space";
import { loadExtendedThinking, saveExtendedThinking } from "@/services";
import React, { createContext, use, useCallback, useEffect, useMemo, useState } from "react";

const MODELS: readonly AiModel[] = [
  {
    id: "opus-4.6",
    label: "Opus 4.6",
    subtitle: "Most capable for ambitious work",
  },
  {
    id: "sonnet-4.6",
    label: "Sonnet 4.6",
    subtitle: "Most efficient for everyday tasks",
  },
  {
    id: "haiku-4.5",
    label: "Haiku 4.5",
    subtitle: "Fastest for quick answers",
  },
];

const MORE_MODELS: readonly AiModel[] = [
  { id: "opus-4.5", label: "Opus 4.5" },
  { id: "opus-3", label: "Opus 3" },
  { id: "sonnet-4.5", label: "Sonnet 4.5" },
];

const ALL_MODELS: readonly AiModel[] = [...MODELS, ...MORE_MODELS];

interface ModelContextValue {
  models: readonly AiModel[];
  selectedModel: string;
  setSelectedModel: (modelId: string) => void;
  extendedThinking: boolean;
  setExtendedThinking: (value: boolean) => void;
}

const ModelContext = createContext<ModelContextValue | null>(null);

export function ModelProvider({ children }: { children: React.ReactNode }) {
  const [selectedModel, setSelectedModel] = useState("sonnet-4.6");
  const [extendedThinking, setExtendedThinkingState] = useState(true);

  useEffect(() => {
    let active = true;
    loadExtendedThinking()
      .then((saved) => {
        if (active && saved !== null) {
          setExtendedThinkingState(saved);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setExtendedThinking = useCallback((next: boolean) => {
    setExtendedThinkingState(next);
    void saveExtendedThinking(next);
  }, []);

  const value = useMemo<ModelContextValue>(
    () => ({
      models: ALL_MODELS,
      selectedModel,
      setSelectedModel,
      extendedThinking,
      setExtendedThinking,
    }),
    [selectedModel, extendedThinking, setExtendedThinking],
  );

  return <ModelContext value={value}>{children}</ModelContext>;
}

export function useModel(): ModelContextValue {
  const context = use(ModelContext);
  if (!context) {
    throw new Error("useModel must be used within a ModelProvider");
  }
  return context;
}
