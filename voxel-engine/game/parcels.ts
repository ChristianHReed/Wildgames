/**
 * What the delivery jobs (game/jobs.ts) give you to carry: other people's things, on their way to somebody. They lie in
 * crates and in the bag like anything else, but no market buys them, and they go back when the job ends. Mail and
 * medicine go in the bag; the rest comes by the crate.
 */
export const PARCELS: Record<string, { icon: string; c: string; c2: string }> = {
  Letter: { icon: "✉️", c: "#f0e6cc", c2: "#c0452f" },
  "Mail sack": { icon: "✉️", c: "#c9b48a", c2: "#b39c70" },
  "Medicine chest": { icon: "🧰", c: "#8a5a3a", c2: "#c0452f" },
  "Roof tiles": { icon: "🧱", c: "#c4633a", c2: "#b0522f" },
  "Fishing nets": { icon: "🪢", c: "#7f8f7a", c2: "#c9b48a" },
  "Barley sacks": { icon: "🌾", c: "#d8c79a", c2: "#c4b080" },
  "Cut timber": { icon: "🪵", c: "#a87a4c", c2: "#7d5836" },
  "Wool fleeces": { icon: "🐑", c: "#efe8d8", c2: "#d9cfb8" },
  "Building stone": { icon: "🪨", c: "#a8a498", c2: "#8c887c" },
  "Vine cuttings": { icon: "🌿", c: "#6f8f3a", c2: "#7a5a3e" },
  "Paper garlands": { icon: "🎏", c: "#f4c6d4", c2: "#e0b43c" },
  "Prize cups": { icon: "🏆", c: "#e0b43c", c2: "#c9a24a" },
  "Wine cups": { icon: "🥂", c: "#b0623f", c2: "#7a3b5c" },
  "Paper lanterns": { icon: "🏮", c: "#ff8a3c", c2: "#c0452f" },
};
export const isParcel = (k: string) => k in PARCELS;
