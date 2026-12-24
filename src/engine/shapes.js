export const SHAPES = ["Bauble", "Star", "Teardrop", "Stocking", "Gingerbread", "Heart", "Bell", "Snowman", "Candy cane", "Velvet bow", "Snowflake", "Pinecone"];

// The database knows shapes 0 to 6. Newer ones travel as a bauble whose first stroke is a tiny tag in the empty
// corner: [0, 1, 0, 0, 0, shape]. So new shapes never need a database change.
export const pack = (a) => (a.s < 7 ? a : { ...a, s: 0, k: [[0, 1, 0, 0, 0, a.s], ...a.k] });
export function unpack(a) {
  const t = a.k?.[0], s = t?.length === 6 && t[1] === 1 && !t[2] && !t[3] && !t[4] ? t[5] : 0;
  return a.s === 0 && s > 6 && s < SHAPES.length ? { ...a, s, k: a.k.slice(1) } : a;
}
