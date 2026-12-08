export function testRafflePurgeIssue(input: {
  role: string;
  status: string;
  featured: boolean;
  hasResult: boolean;
  raffleName: string;
  confirmedName: string;
  confirmedTestData: boolean;
}) {
  if (input.role !== "OWNER" && input.role !== "ADMINISTRATOR") return "ROLE" as const;
  if (input.status !== "COMPLETED" || input.featured || input.hasResult) return "PROTECTED" as const;
  if (!input.confirmedTestData || input.confirmedName.trim() !== input.raffleName) return "CONFIRMATION" as const;
  return null;
}
