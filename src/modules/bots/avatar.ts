import { Avatar, Style } from "@dicebear/core";
import gaze3d from "@dicebear/styles/gaze-3d.json";

const gaze3dStyle = new Style(gaze3d);

export function getBotAvatarDataUri(seed: string, size = 64): string {
  const resolvedSeed = seed.trim() || "echo";

  return new Avatar(gaze3dStyle, {
    seed: resolvedSeed,
    size,
  }).toDataUri();
}

const RANDOM_ADJECTIVES = [
  "lunar",
  "nova",
  "pixel",
  "cobalt",
  "ember",
  "prism",
  "velvet",
  "solaris",
  "cipher",
  "aurora",
];

const RANDOM_NOUNS = [
  "echo",
  "spark",
  "atlas",
  "orbit",
  "pulse",
  "drift",
  "quill",
  "nexus",
  "scout",
  "relay",
];

export function generateAvatarSeed(): string {
  const adj =
    RANDOM_ADJECTIVES[Math.floor(Math.random() * RANDOM_ADJECTIVES.length)];
  const noun = RANDOM_NOUNS[Math.floor(Math.random() * RANDOM_NOUNS.length)];
  const suffix = Math.floor(100 + Math.random() * 900);
  return `${adj}-${noun}-${suffix}`;
}
