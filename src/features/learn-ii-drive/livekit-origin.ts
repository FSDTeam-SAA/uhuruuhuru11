export function liveKitOrigin() {
  try {
    const url = new URL(process.env.LIVEAVATAR_LIVEKIT_ORIGIN ?? "");
    if (url.protocol === "wss:" && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash) return url.origin;
  } catch {
    return;
  }
}
