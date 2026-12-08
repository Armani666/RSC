"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";

export function ShareButton({ title, text = "Conoce Suerte Clara", url }: { title?: string; text?: string; url?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const data = { title: title ?? document.title, text, url: url ?? window.location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(data.url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(data.url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      } catch {
        setCopied(false);
      }
    }
  }

  return <button className="share-button" type="button" onClick={() => void share()}>
    <Share2 size={18} aria-hidden="true" />{copied ? "Enlace copiado" : "Compartir"}
  </button>;
}
