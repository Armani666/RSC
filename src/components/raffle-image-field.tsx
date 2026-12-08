"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

export function RaffleImageField({ currentImage, currentGallery = [], allowUploads = true }: { currentImage: string; currentGallery?: string[]; allowUploads?: boolean }) {
  const [preview, setPreview] = useState(currentImage);
  const [gallery, setGallery] = useState(currentGallery);
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (preview.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);

  return <div className="raffle-image-editor raffle-gallery-editor">
    <div className="raffle-image-preview"><Image src={preview} alt="Vista previa de la portada de la rifa" fill unoptimized sizes="(max-width: 700px) 100vw, 480px" /></div>
    <div className="raffle-image-fields">
      <label>Foto de portada <span className="muted">(principal)</span>
        <input name="imageUrl" type="text" inputMode="url" maxLength={1000} placeholder="https://sitio.com/imagen.webp" defaultValue={currentImage}
          onChange={(event) => {
            const value = event.target.value;
            if (value.startsWith("https://") || (value.startsWith("/") && !value.startsWith("//"))) {
              if (fileInput.current) fileInput.current.value = "";
              setPreview(value);
            }
          }} />
      </label>
      {allowUploads ? <>
        <label>O subir portada desde tu dispositivo
          <input ref={fileInput} name="imageFile" type="file" accept="image/jpeg,image/png,image/webp"
            onChange={(event) => { const file = event.target.files?.[0]; if (file) setPreview(URL.createObjectURL(file)); }} />
        </label>
        <small>JPG, PNG o WebP · máximo 2 MB por imagen.</small>
      </> : <small>Para mantener el hosting en $0, agrega fotos con enlaces HTTPS directos.</small>}
    </div>
    <div className="raffle-gallery-manager">
      <div><strong>Fotos adicionales para la galería</strong><small>Los clientes podrán ampliarlas y recorrerlas. Hasta 20 fotos adicionales{allowUploads ? " combinando archivos y enlaces" : " con enlaces"}.</small></div>
      <label>Enlaces directos a imágenes públicas (uno por línea)
        <textarea name="galleryUrls" rows={3} placeholder="https://sitio.com/foto-1.webp&#10;https://sitio.com/foto-2.jpg" />
      </label>
      <small>Usa enlaces HTTPS públicos que abran directamente la imagen; los enlaces privados o páginas de Drive no se mostrarán.</small>
      {allowUploads && <>
        <label>O subir archivos desde tu dispositivo (hasta 2 por guardado)
          <input type="file" name="galleryFiles" accept="image/jpeg,image/png,image/webp" multiple
          onChange={(event) => setSelectedFiles(Array.from(event.target.files ?? []).map(({ name }) => name))} />
        </label>
        {selectedFiles.length > 0 && <small>{selectedFiles.length} archivo(s) seleccionado(s): {selectedFiles.join(", ")}</small>}
      </>}
      {gallery.length > 0 && <div className="raffle-gallery-existing">{gallery.map((url) => <div className="raffle-gallery-thumb" key={url}>
        <Image src={url} alt="Foto adicional de la rifa" fill unoptimized sizes="110px" />
        <button type="button" aria-label="Quitar foto de la galería" onClick={() => setGallery((items) => items.filter((item) => item !== url))}>×</button>
        <input type="hidden" name="galleryKeep" value={url} />
      </div>)}</div>}
    </div>
  </div>;
}
