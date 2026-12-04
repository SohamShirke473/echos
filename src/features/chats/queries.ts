export const chatQueryKeys = {
  all: ["chats"] as const,
  sidebar: () => [...chatQueryKeys.all, "sidebar"] as const,
};
