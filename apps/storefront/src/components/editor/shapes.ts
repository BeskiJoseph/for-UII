/** Original vector sticker paths, drawn in a 100x100 box. */
export const stickerPaths = {
  heart: "M50 88 C10 58 6 36 22 22 C34 12 46 18 50 30 C54 18 66 12 78 22 C94 36 90 58 50 88 Z",
  star: "M50 6 L61 38 L95 38 L67 58 L78 92 L50 71 L22 92 L33 58 L5 38 L39 38 Z",
  leaf: "M12 88 C12 40 40 12 90 10 C90 60 62 88 12 88 Z M14 86 C34 66 54 46 76 24",
  sun: "M50 30 A20 20 0 1 1 49.9 30 Z M50 4 V16 M50 84 V96 M4 50 H16 M84 50 H96 M17 17 L26 26 M74 74 L83 83 M83 17 L74 26 M26 74 L17 83",
} as const;

export type StickerKind = keyof typeof stickerPaths;

export const stickerLabels: Record<StickerKind, string> = {
  heart: "Heart",
  star: "Star",
  leaf: "Leaf",
  sun: "Sun",
};
