export function winnerStoryNeedsConsent(input: {
  photoUrl: string | null;
  testimonial: string;
  publicationUrl: string | null;
}) {
  return Boolean(input.photoUrl || input.testimonial.trim() || input.publicationUrl);
}
