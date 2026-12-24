export interface GoalMilestone {
  m: number;
  what: string;
  n?: number;
}

export const GOALS: GoalMilestone[] = [
  [1.8, "a grown-up"],
  [2.7, "a polar bear standing up"],
  [4.4, "a double-decker bus"],
  [5.5, "a giraffe"],
  [9, "a two-storey house"],
  [15, "a five-storey building"],
  [23, "the Rockefeller Center tree"],
  [35, "a ten-storey building"],
  [56, "the Leaning Tower of Pisa"],
  [93, "the Statue of Liberty"],
  [116, "the tallest living tree on Earth"],
  [139, "the Great Pyramid"],
  [330, "the Eiffel Tower"],
  [443, "the Empire State Building"],
  [828, "the Burj Khalifa"],
  [8849, "Mount Everest"],
].map(([m, what]) => ({ m: m as number, what: what as string }));

export const RULER_STOPS: string[] = [
  "Ground",
  "Grown-up",
  "Polar bear",
  "Double-decker bus",
  "Giraffe",
  "Two-storey house",
  "Five-storey building",
  "Rockefeller tree",
  "Ten-storey building",
  "Tower of Pisa",
  "Statue of Liberty",
  "Tallest living tree",
  "Great Pyramid",
  "Eiffel Tower",
  "Empire State",
  "Burj Khalifa",
  "Mount Everest",
];

export const BRUSH_SIZES = [5, 10, 20, 36] as const;
export const BRUSH_LABELS = ["Fine", "Medium", "Thick", "Huge"] as const;
