export const botAvatarSeedsById = {
  1: "echos-face-01",
  2: "echos-face-02",
  3: "echos-face-03",
  4: "echos-face-04",
  5: "echos-face-05",
  6: "echos-face-06",
  7: "echos-face-07",
  8: "echos-face-08",
  9: "echos-face-09",
  10: "echos-face-10",
  11: "echos-face-11",
  12: "echos-face-12",
} as const;

const avatarIds = Object.keys(botAvatarSeedsById).map(Number);

export function isBotAvatarId(id: number) {
  return Number.isInteger(id) && Object.hasOwn(botAvatarSeedsById, id);
}

export function getBotAvatarSeed(id: number) {
  return (
    botAvatarSeedsById[id as keyof typeof botAvatarSeedsById] ??
    botAvatarSeedsById[1]
  );
}

export function getRandomBotAvatarId(currentId?: number) {
  const candidates = avatarIds.filter((id) => id !== currentId);
  const index = Math.floor(Math.random() * candidates.length);
  return candidates[index] ?? avatarIds[0];
}
