import "server-only";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { env } from "@/lib/env";

const nvidia = createOpenAICompatible({
  name: "nvidia",
  baseURL: "https://integrate.api.nvidia.com/v1",
  headers: {
    Authorization: `Bearer ${env.NVIDIA_API_KEY}`,
  },
});

export const nvidiaModels = {
  minimaxM31Flash: nvidia.chatModel("minimaxai/minimax-m3.1-flash"),
  step5Preview: nvidia.chatModel("stepfun-ai/step-5-preview"),
  nemotron35SuperVl: nvidia.chatModel("nvidia/nemotron-3.5-super-vl-120b-a12b"),
};
