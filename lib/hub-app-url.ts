export function getHubAppUrl(): URL | null {
  const configuredUrl = process.env.HUB_APP_URL?.trim();
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();
  let vercelUrl: URL | null = null;
  if (vercelHost) {
    try {
      vercelUrl = new URL(`https://${vercelHost}`);
    } catch {
      return null;
    }
  }

  if (!configuredUrl) return vercelUrl;

  try {
    const url = new URL(configuredUrl);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return null;
    }
    if (
      process.env.NODE_ENV === "production" &&
      ["localhost", "127.0.0.1", "::1"].includes(url.hostname)
    ) {
      return vercelUrl;
    }
    return url;
  } catch {
    return null;
  }
}
