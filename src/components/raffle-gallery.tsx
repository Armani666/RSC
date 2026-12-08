"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export function RaffleGallery({ cover, photos, alt, compact = false }: { cover: string; photos: string[]; alt: string; compact?: boolean }) {
  const images = [...new Set([cover, ...photos].filter(Boolean))];
  const [active, setActive] = useState<number | null>(null);
  const close = () => setActive(null);
  const previous = () => setActive((index) => index === null ? null : (index + images.length - 1) % images.length);
  const next = () => setActive((index) => index === null ? null : (index + 1) % images.length);

  useEffect(() => {
    if (active === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
      if (event.key === "ArrowLeft") setActive((index) => index === null ? null : (index + images.length - 1) % images.length);
      if (event.key === "ArrowRight") setActive((index) => index === null ? null : (index + 1) % images.length);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, images.length]);

  return <div className={`raffle-gallery${compact ? " compact" : ""}`}>
    <button className="raffle-gallery-cover" type="button" onClick={() => setActive(0)} aria-label="Ampliar foto de la rifa">
      <Image src={cover} alt={alt} fill priority unoptimized sizes="(max-width: 760px) 100vw, 55vw" />
      <span>{compact ? "Ampliar fotos" : `Ver fotos ${images.length > 1 ? `· 1/${images.length}` : "ampliadas"}`}</span>
    </button>
    {!compact && images.length > 1 && <div className="raffle-gallery-thumbnails" aria-label="Fotos de la rifa">
      {images.map((src, index) => <button type="button" key={`${src}-${index}`} onClick={() => setActive(index)} aria-label={`Ver foto ${index + 1} de ${images.length}`}>
        <Image src={src} alt="" fill unoptimized sizes="92px" />
      </button>)}
    </div>}
    {active !== null && typeof document !== "undefined" && createPortal(<div className="raffle-gallery-lightbox" role="presentation" onClick={close}>
      <section className="raffle-gallery-dialog" role="dialog" aria-modal="true" aria-label={`${alt}: foto ${active + 1} de ${images.length}`} onClick={(event) => event.stopPropagation()}>
        <button className="raffle-gallery-close" type="button" onClick={close} aria-label="Cerrar galería"><X /></button>
        {images.length > 1 && <button className="raffle-gallery-arrow previous" type="button" onClick={previous} aria-label="Foto anterior"><ChevronLeft /></button>}
        <Image src={images[active]} alt={`${alt} · foto ${active + 1}`} width={1600} height={1200} unoptimized />
        {images.length > 1 && <button className="raffle-gallery-arrow next" type="button" onClick={next} aria-label="Foto siguiente"><ChevronRight /></button>}
        {images.length > 1 && <span className="raffle-gallery-count">{active + 1} / {images.length}</span>}
      </section>
    </div>, document.body)}
  </div>;
}
