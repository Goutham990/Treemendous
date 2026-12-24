import type { Ornament, Stroke } from "../types/ornament";

// Hand-crafted decorative stroke patterns on the 200x200 ornament grid.
const patterns: Record<string, (c: number) => Stroke[]> = {
  stripes: (c) => [
    [c, 10, 42, 76, 100, 68, 158, 76],
    [c, 10, 34, 108, 100, 100, 166, 108],
    [c, 10, 46, 140, 100, 134, 154, 140],
  ],
  polka: (c) => [
    [c, 14, 72, 74],
    [c, 14, 128, 74],
    [c, 16, 100, 108],
    [c, 14, 68, 136],
    [c, 14, 132, 136],
  ],
  smile: (c) => [
    [c, 11, 82, 82],
    [c, 11, 118, 82],
    [c, 9, 76, 114, 100, 130, 124, 114],
  ],
  zigzag: (c) => [
    [c, 9, 44, 108, 66, 86, 88, 108, 112, 86, 134, 108, 156, 86],
    [c, 7, 56, 138, 100, 126, 144, 138],
  ],
  candy: (c) => [
    [c, 14, 118, 168, 144, 152],
    [c, 14, 118, 134, 144, 118],
    [c, 14, 118, 100, 144, 84],
    [c, 14, 106, 62, 126, 44],
  ],
  sparkle: (c) => [
    [c, 8, 100, 74, 100, 134],
    [c, 8, 70, 104, 130, 104],
    [c, 6, 78, 82, 122, 126],
    [c, 6, 122, 82, 78, 126],
  ],
  icing: (c) => [
    [c, 10, 78, 54],
    [c, 10, 122, 54],
    [c, 9, 86, 74, 100, 82, 114, 74],
    [c, 13, 100, 108],
    [c, 13, 100, 134],
  ],
  band: (c) => [
    [c, 12, 48, 106, 100, 118, 152, 106],
    [1, 10, 100, 146],
  ],
  snow: (c) => [
    [c, 9, 100, 56, 100, 156],
    [c, 9, 52, 106, 148, 106],
    [c, 8, 66, 72, 134, 140],
    [c, 8, 134, 72, 66, 140],
  ],
};

interface SeedSpec {
  name: string;
  country: string;
  s: number;
  c: number;
  p: keyof typeof patterns;
  pc: number;
  jingles: number;
  message: string;
}

const SEED_SPECS: SeedSpec[] = [
  { name: "Ananya", country: "IN", s: 0, c: 0, p: "sparkle", pc: 1, jingles: 14, message: "Warm wishes from Kolkata to everyone decorating!" },
  { name: "Liam", country: "GB", s: 1, c: 1, p: "sparkle", pc: 4, jingles: 9, message: "Shine bright all winter long." },
  { name: "Mei", country: "JP", s: 2, c: 8, p: "stripes", pc: 4, jingles: 12, message: "First snow just landed outside my window." },
  { name: "Mateo", country: "BR", s: 3, c: 0, p: "band", pc: 4, jingles: 7, message: "Sunny holiday cheer from Rio!" },
  { name: "Clara", country: "DE", s: 4, c: 7, p: "icing", pc: 4, jingles: 19, message: "Freshly baked ginger snaps." },
  { name: "Noah", country: "CA", s: 5, c: 0, p: "polka", pc: 6, jingles: 11, message: "Sending cozy vibes through the cold." },
  { name: "Sofia", country: "IT", s: 6, c: 1, p: "stripes", pc: 0, jingles: 8, message: "Ring the bells for a kind new year." },
  { name: "Kaito", country: "JP", s: 7, c: 4, p: "smile", pc: 5, jingles: 16, message: "Best snowman on the block." },
  { name: "Hannah", country: "US", s: 8, c: 4, p: "candy", pc: 0, jingles: 10, message: "Peppermint everything this season." },
  { name: "Elena", country: "ES", s: 9, c: 2, p: "polka", pc: 1, jingles: 6, message: "Tied this velvet bow with care." },
  { name: "Lucas", country: "SE", s: 10, c: 8, p: "snow", pc: 4, jingles: 13, message: "May your days be crisp and bright." },
  { name: "Priya", country: "IN", s: 11, c: 7, p: "zigzag", pc: 1, jingles: 5, message: "From our little corner of the world." },
  { name: "Chloe", country: "FR", s: 0, c: 6, p: "polka", pc: 4, jingles: 4, message: "Joyeuses fêtes to all!" },
  { name: "Omar", country: "EG", s: 1, c: 3, p: "sparkle", pc: 1, jingles: 8, message: "Stargazing tonight." },
  { name: "Freya", country: "NO", s: 10, c: 4, p: "snow", pc: 8, jingles: 15, message: "Northern lights looked unreal tonight." },
  { name: "Arjun", country: "IN", s: 0, c: 2, p: "zigzag", pc: 1, jingles: 6, message: "Happy holidays from Kharagpur!" },
  { name: "Mina", country: "KR", s: 5, c: 6, p: "sparkle", pc: 4, jingles: 9, message: "Make a wish when it hits the top." },
  { name: "Sam", country: "AU", s: 2, c: 1, p: "polka", pc: 0, jingles: 3, message: "Hanging this in 32°C sunshine." },
  { name: "Nora", country: "NL", s: 3, c: 2, p: "stripes", pc: 4, jingles: 5, message: "Hope this brings a smile today." },
  { name: "Leo", country: "MX", s: 4, c: 7, p: "icing", pc: 6, jingles: 7, message: "Don't eat the cookie!" },
  { name: "Zara", country: "AE", s: 6, c: 1, p: "band", pc: 4, jingles: 4, message: "Aiming for the Burj Khalifa milestone." },
  { name: "Finn", country: "IE", s: 8, c: 4, p: "candy", pc: 2, jingles: 6, message: "Minty green cane for luck." },
  { name: "Yuki", country: "JP", s: 7, c: 4, p: "smile", pc: 0, jingles: 11, message: "Happy holidays everyone." },
  { name: "Maya", country: "US", s: 9, c: 0, p: "sparkle", pc: 1, jingles: 8, message: "Classic red and gold." },
  { name: "Rohan", country: "IN", s: 1, c: 1, p: "sparkle", pc: 0, jingles: 4, message: "One ornament taller!" },
  { name: "Isla", country: "NZ", s: 0, c: 3, p: "snow", pc: 4, jingles: 7, message: "Summer solstice greetings." },
  { name: "Felix", country: "AT", s: 11, c: 7, p: "polka", pc: 4, jingles: 5, message: "Picked this from the alpine woods." },
  { name: "Aisha", country: "KE", s: 2, c: 9, p: "sparkle", pc: 1, jingles: 6, message: "Purple and gold shimmer." },
  { name: "Elias", country: "FI", s: 10, c: 3, p: "snow", pc: 4, jingles: 10, message: "Greetings from the snowy north." },
  { name: "Tessa", country: "BE", s: 5, c: 0, p: "zigzag", pc: 4, jingles: 3, message: "Hot chocolate weather." },
  { name: "Hugo", country: "PT", s: 0, c: 9, p: "stripes", pc: 8, jingles: 4, message: "For a peaceful year ahead." },
  { name: "Jihoon", country: "KR", s: 4, c: 7, p: "icing", pc: 1, jingles: 5, message: "Golden buttons on my gingerbread." },
  { name: "Amelie", country: "CH", s: 6, c: 1, p: "sparkle", pc: 4, jingles: 6, message: "Echoes from the mountains." },
  { name: "Daniel", country: "ZA", s: 3, c: 3, p: "polka", pc: 4, jingles: 2, message: "Adding a little blue to the branches." },
  { name: "Ruby", country: "GB", s: 9, c: 6, p: "band", pc: 4, jingles: 7, message: "Soft pink velvet bow." },
  { name: "Sora", country: "TW", s: 8, c: 4, p: "candy", pc: 9, jingles: 5, message: "Plum-striped candy cane." },
  { name: "Victor", country: "PL", s: 1, c: 4, p: "sparkle", pc: 1, jingles: 8, message: "A bright star for everyone here." },
  { name: "Leila", country: "TR", s: 0, c: 0, p: "band", pc: 1, jingles: 4, message: "Tea and cookies ready." },
  { name: "Theo", country: "DK", s: 7, c: 4, p: "smile", pc: 5, jingles: 6, message: "Hygge season is the best." },
  { name: "Grace", country: "SG", s: 2, c: 2, p: "polka", pc: 1, jingles: 5, message: "Twinkling lights on Orchard Road." },
];

export function createSeedOrnaments(): Ornament[] {
  const baseTime = Date.now() - SEED_SPECS.length * 600_000;
  return SEED_SPECS.map((spec, idx) => ({
    id: idx + 1,
    name: spec.name,
    country: spec.country,
    message: spec.message,
    jingles: spec.jingles,
    at: null,
    art: {
      s: spec.s,
      c: spec.c,
      k: patterns[spec.p](spec.pc),
    },
    createdAt: baseTime + idx * 600_000,
  }));
}
