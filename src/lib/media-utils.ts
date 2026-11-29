export type MediaKind = "image" | "video" | "file";

export function detectMediaKind(url: string): MediaKind {
  const lower = url.toLowerCase();
  if (
    lower.includes("/video/upload/") ||
    /\.(mp4|webm|mov|m4v|ogg)(\?|$)/.test(lower)
  ) {
    return "video";
  }
  if (
    lower.includes("/raw/upload/") ||
    /\.(pdf|doc|docx|xls|xlsx|txt|zip)(\?|$)/.test(lower)
  ) {
    return "file";
  }
  return "image";
}
