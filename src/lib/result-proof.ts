export function splitDrawValueForRule(rawValue: string, digits: number, winningNumber: number) {
  if (!/^\d+$/.test(rawValue) || !Number.isInteger(digits) || digits < 1 || digits > rawValue.length ||
    !Number.isSafeInteger(winningNumber) || winningNumber < 0) return null;

  const prefix = rawValue.slice(0, -digits);
  const suffix = rawValue.slice(-digits);
  const expected = String(winningNumber).padStart(digits, "0");
  return { prefix, suffix, matches: suffix === expected };
}
