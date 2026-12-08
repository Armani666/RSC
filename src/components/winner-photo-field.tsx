"use client";

import Image from "next/image";
import { UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function WinnerPhotoField({ currentImage, allowUploads = true }: { currentImage: string | null; allowUploads?: boolean }) {
  const [preview, setPreview] = useState(currentImage ?? "");
  const fileInput = useRef<HTMLInputElement>(null);
  const photoUrlInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (preview.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);

  return <div className="winner-photo-editor">
    <div className="winner-photo-preview">
      {preview ? <Image src={preview} alt="Vista previa de la foto del ganador" fill unoptimized sizes="120px" /> : <UserRound size={34} aria-hidden="true" />}
    </div>
    <div className="winner-photo-fields">
      {allowUploads && <label>Subir desde el celular o computadora
        <input ref={fileInput} name="winnerPhotoFile" type="file" accept="image/jpeg,image/png,image/webp"
          onChange={(event) => { const file = event.target.files?.[0]; if (file) setPreview(URL.createObjectURL(file)); }} />
      </label>}
      <label>O pegar enlace HTTPS
        <input ref={photoUrlInput} name="photoUrl" type="text" inputMode="url" maxLength={1000} defaultValue={currentImage ?? ""}
          placeholder="https://sitio.com/foto.jpg"
          onChange={(event) => {
            const value = event.target.value;
            if (!value) {
              if (fileInput.current) fileInput.current.value = "";
              setPreview("");
              return;
            }
            if (value.startsWith("https://") || (value.startsWith("/") && !value.startsWith("//"))) {
              if (fileInput.current) fileInput.current.value = "";
              setPreview(value);
            }
          }} />
      </label>
      <button className="text-link winner-photo-remove" type="button" disabled={!preview} onClick={() => {
        if (fileInput.current) fileInput.current.value = "";
        if (photoUrlInput.current) photoUrlInput.current.value = "";
        setPreview("");
      }}>Quitar foto</button>
      <small>{allowUploads ? "Elige la foto de la galería. JPG, PNG o WebP de hasta 2 MB." : "Para mantener el hosting en $0, usa un enlace HTTPS directo."}</small>
    </div>
  </div>;
}
