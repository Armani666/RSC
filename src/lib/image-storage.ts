import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";

export async function savePublicImageUpload(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > 2 * 1024 * 1024) throw new Error("La imagen debe pesar máximo 2 MB.");
  const allowed = new Map([
    ["image/jpeg", { ext: "jpg", signature: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
    ["image/png", { ext: "png", signature: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) }],
    ["image/webp", { ext: "webp", signature: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" }],
  ]);
  const imageType = allowed.get(file.type);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!imageType || !imageType.signature(bytes)) throw new Error("Usa una imagen JPG, PNG o WebP válida.");
  const fileName = randomUUID() + "." + imageType.ext;
  if (process.env.NODE_ENV === "production") {
    if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) throw new Error("Falta conectar Vercel Blob al proyecto para guardar imágenes.");
    const blob = await put("suerte-clara/" + fileName, new Blob([bytes], { type: file.type }), {
      access: "public", addRandomSuffix: true, contentType: file.type,
    });
    return blob.url;
  }
  const uploadDirectory = path.join(process.cwd(), "public", "uploads");
  await mkdir(uploadDirectory, { recursive: true });
  await writeFile(path.join(uploadDirectory, fileName), bytes, { flag: "wx" });
  return "/uploads/" + fileName;
}
