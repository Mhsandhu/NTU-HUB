export const hubAdminEmail =
  process.env.NEXT_PUBLIC_HUB_ADMIN_EMAIL?.trim().toLowerCase() ?? "";

export function isHubOwnerEmail(email: unknown) {
  return (
    typeof email === "string" &&
    hubAdminEmail.length > 0 &&
    email.trim().toLowerCase() === hubAdminEmail
  );
}

export function getSafeAdminNext(value: string | null) {
  return getSafeNext(value, (path) => path === "/admin" || path.startsWith("/admin/"));
}

const studentPages = new Set(["/my-semester", "/study-plan", "/gpa-calculator", "/past-papers", "/lost-and-found"]);

export function getSafeStudentNext(value: string | null) {
  return getSafeNext(value, (path) => studentPages.has(path));
}

function getSafeNext(value: string | null, allowsPath: (path: string) => boolean) {
  if (!value || value.startsWith("//")) return null;

  try {
    const url = new URL(value, "https://ntu-hub.invalid");
    if (
      url.origin !== "https://ntu-hub.invalid" ||
      !allowsPath(url.pathname)
    ) {
      return null;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
