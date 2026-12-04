"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createBot,
  deleteBotFromChat,
  updateBotSettings,
} from "@/features/bots/actions";
import type { BotFormInput } from "@/features/bots/schema";
import { chatQueryKeys } from "@/features/chats/queries";

export function useBotMutations() {
  const queryClient = useQueryClient();
  const refreshChats = () =>
    queryClient.invalidateQueries({ queryKey: chatQueryKeys.all });

  const create = useMutation({
    mutationFn: createBot,
    onSuccess: (result) => (result.success ? refreshChats() : undefined),
  });

  const updateSettings = useMutation({
    mutationFn: ({ chatId, input }: { chatId: string; input: BotFormInput }) =>
      updateBotSettings(chatId, input),
    onSuccess: (result) => (result.success ? refreshChats() : undefined),
  });

  const remove = useMutation({
    mutationFn: deleteBotFromChat,
    onSuccess: (result) => (result.success ? refreshChats() : undefined),
  });

  return { create, updateSettings, remove };
}
