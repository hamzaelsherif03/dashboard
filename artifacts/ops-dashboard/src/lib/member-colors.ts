export interface MemberColor {
  bg: string;
  border: string;
  text: string;
  dot: string;
  subtle: string;
}

const PALETTE: MemberColor[] = [
  { bg: "rgba(45,212,191,0.12)", border: "rgba(45,212,191,0.4)", text: "#5eead4", dot: "#2dd4bf", subtle: "rgba(45,212,191,0.06)" },
  { bg: "rgba(167,139,250,0.12)", border: "rgba(167,139,250,0.4)", text: "#c4b5fd", dot: "#a78bfa", subtle: "rgba(167,139,250,0.06)" },
  { bg: "rgba(251,146,60,0.12)",  border: "rgba(251,146,60,0.4)",  text: "#fdba74", dot: "#fb923c", subtle: "rgba(251,146,60,0.06)"  },
  { bg: "rgba(244,114,182,0.12)", border: "rgba(244,114,182,0.4)", text: "#f9a8d4", dot: "#f472b6", subtle: "rgba(244,114,182,0.06)" },
  { bg: "rgba(74,222,128,0.12)",  border: "rgba(74,222,128,0.4)",  text: "#86efac", dot: "#4ade80", subtle: "rgba(74,222,128,0.06)"  },
  { bg: "rgba(56,189,248,0.12)",  border: "rgba(56,189,248,0.4)",  text: "#7dd3fc", dot: "#38bdf8", subtle: "rgba(56,189,248,0.06)"  },
  { bg: "rgba(250,204,21,0.12)",  border: "rgba(250,204,21,0.4)",  text: "#fde68a", dot: "#facc15", subtle: "rgba(250,204,21,0.06)"  },
  { bg: "rgba(248,113,113,0.12)", border: "rgba(248,113,113,0.4)", text: "#fca5a5", dot: "#f87171", subtle: "rgba(248,113,113,0.06)" },
];

const assignedColors = new Map<number, MemberColor>();
let nextIndex = 0;

export function getMemberColor(memberId: number): MemberColor {
  if (!assignedColors.has(memberId)) {
    assignedColors.set(memberId, PALETTE[nextIndex % PALETTE.length]);
    nextIndex++;
  }
  return assignedColors.get(memberId)!;
}

export function seedMemberColors(memberIds: number[]): void {
  for (const id of memberIds) {
    getMemberColor(id);
  }
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}
