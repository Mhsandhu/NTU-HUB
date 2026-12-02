export const reportReasons = ["Wrong course", "Unreadable file", "Incorrect details", "Other"] as const;
export const reportDetailsLimit = 1000;

export function parseResourceReport(value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { resourceId, reason, details } = value as Record<string, unknown>;
  if (typeof resourceId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(resourceId)) return null;
  if (!reportReasons.some(item => item === reason) || typeof details !== "string") return null;
  const message = details.trim();
  if (message.length > reportDetailsLimit || (reason === "Other" && !message)) return null;
  return { resourceId, reason: reason as typeof reportReasons[number], details: message };
}
