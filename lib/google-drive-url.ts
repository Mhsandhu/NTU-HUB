export function getGoogleDriveUrl(value: string): string | null {
  const address = value.trim();
  if (address.length > 2048 || !address.startsWith("https://drive.google.com/") || /[\s\\]/.test(address)) return null;
  try {
    const url = new URL(address);
    const fileOrFolder = /^\/(?:file\/d\/[\w-]+(?:\/view)?|drive\/(?:u\/\d+\/)?folders\/[\w-]+)\/?$/.test(url.pathname);
    if (fileOrFolder) return url.href.length <= 2048 ? url.href : null;
    const id = url.searchParams.get("id");
    if (url.pathname !== "/open" || !id || !/^[\w-]+$/.test(id)) return null;
    url.searchParams.delete("id");
    url.search = new URLSearchParams([["id", id], ...url.searchParams]).toString();
    return url.href.length <= 2048 ? url.href : null;
  } catch {
    return null;
  }
}
