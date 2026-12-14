/** Whole numbers read as "13", fractions as "0.64". */
export const formatValue = (v: number): string => (Number.isInteger(v) ? String(v) : v.toFixed(2));
