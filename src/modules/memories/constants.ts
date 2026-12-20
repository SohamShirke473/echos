export const memoryCategoryValues = [
  "fact",
  "preference",
  "goal",
  "instruction",
  "context",
  "decision",
] as const;

export type MemoryCategory = (typeof memoryCategoryValues)[number];
