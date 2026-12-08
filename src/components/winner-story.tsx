import { WinnerPhotoViewer } from "@/components/winner-photo-viewer";

type Props = {
  photoUrl: string | null;
  testimonial: string | null;
  consentAt: Date | null;
  raffleName: string;
};

export function WinnerStory({ photoUrl, testimonial, consentAt, raffleName }: Props) {
  if (!consentAt) return null;
  const safePhoto = photoUrl && (/^https:\/\//i.test(photoUrl) || /^\/uploads\/[0-9a-f-]{36}\.(?:jpg|png|webp)$/i.test(photoUrl)) ? photoUrl : null;
  if (!safePhoto && !testimonial) return null;
  return <div className="winner-story">
    {safePhoto && <WinnerPhotoViewer src={safePhoto} />}
    {testimonial && <blockquote>“{testimonial}”</blockquote>}
    <p className="winner-story-caption">Ganador de la rifa {raffleName}. Foto y comentario compartidos con autorización.</p>
  </div>;
}
