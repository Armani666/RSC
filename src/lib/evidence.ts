const allowedHosts = ["youtube.com", "youtu.be", "facebook.com", "fb.watch", "lotterianacional.gob.mx", "loterianacional.mx", "gob.mx"];

export function parseEvidenceUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowed = allowedHosts.some((domain) => domain === "gob.mx" ? host === domain || host === "www.gob.mx" : host === domain || host.endsWith("." + domain));
    if (url.protocol !== "https:" || !allowed) return null;
    if (host === "gob.mx" && !/loteria|lotenal/i.test(url.pathname)) return null;
    return url;
  } catch { return null; }
}

export function evidenceSite(value: string) {
  const url = parseEvidenceUrl(value);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  if (host.includes("youtube") || host === "youtu.be") return "YouTube";
  if (host.includes("facebook") || host === "fb.watch") return "Facebook";
  return "Lotería Nacional";
}
