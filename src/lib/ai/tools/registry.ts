import type { ToolSet } from "ai";
import { createMemoryTools } from "./memory";

export function createAgentToolRegistry(mcpTools: ToolSet = {}) {
  const builtInTools = createMemoryTools();
  const conflicts = Object.keys(mcpTools).filter(
    (name) => name in builtInTools,
  );

  if (conflicts.length > 0) {
    throw new Error(
      `Integrated tools cannot override built-in tools: ${conflicts.join(", ")}`,
    );
  }

  return { ...builtInTools, ...mcpTools };
}
