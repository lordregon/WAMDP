import type { ToolAccessMode } from "@/models/preferences";
import { useState } from "react";

export function useCapabilitiesViewModel() {
  const [artifacts, setArtifacts] = useState(true);
  const [codeExecution, setCodeExecution] = useState(true);
  const [webSearch, setWebSearch] = useState(true);
  const [searchChats, setSearchChats] = useState(true);
  const [generateMemory, setGenerateMemory] = useState(true);
  const [toolAccess, setToolAccess] = useState<ToolAccessMode>("auto");

  return {
    artifacts,
    setArtifacts,
    codeExecution,
    setCodeExecution,
    webSearch,
    setWebSearch,
    searchChats,
    setSearchChats,
    generateMemory,
    setGenerateMemory,
    toolAccess,
    setToolAccess,
  };
}
