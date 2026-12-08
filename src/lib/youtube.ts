const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be"]);

export function youtubeEmbedUrl(rawUrl: string | null | undefined) {
  if (!rawUrl) return null;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null;
    const videoId = url.hostname.toLowerCase().endsWith("youtu.be")
      ? url.pathname.split("/").filter(Boolean)[0]
      : url.pathname === "/watch" ? url.searchParams.get("v")
        : url.pathname.match(/^\/(?:live|embed)\/([A-Za-z0-9_-]{11})\/?$/)?.[1];
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
    return `https://www.youtube-nocookie.com/embed/${videoId}`;
  } catch {
    return null;
  }
}
