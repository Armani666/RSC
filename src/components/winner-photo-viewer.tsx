"use client";

import Image from "next/image";
import { useState } from "react";

export function WinnerPhotoViewer({ src }: { src: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className="winner-story-photo-button" type="button" onClick={() => setOpen(true)} aria-label="Ampliar foto del ganador">
      <Image className="winner-story-photo" src={src} alt="Foto compartida por el ganador" width={240} height={240} unoptimized />
      <span>Ver foto</span>
    </button>
    {open && <div className="winner-photo-lightbox" role="presentation" onClick={() => setOpen(false)}>
      <section className="winner-photo-lightbox-panel" role="dialog" aria-modal="true" aria-label="Foto del ganador" onClick={(event) => event.stopPropagation()}>
        <button className="winner-photo-lightbox-close" type="button" onClick={() => setOpen(false)} aria-label="Cerrar foto">×</button>
        <Image src={src} alt="Foto compartida por el ganador" width={1200} height={1200} unoptimized />
      </section>
    </div>}
  </>;
}
