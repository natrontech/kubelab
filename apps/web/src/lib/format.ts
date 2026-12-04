/** 45 → "45 min", 90 → "1.5 h", 300 → "5 h". */
export const duration = (min: number) =>
	min < 60 ? `${min} min` : `${Math.round(min / 30) / 2} h`;
