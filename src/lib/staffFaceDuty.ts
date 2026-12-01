/**
 * Duty-window decision only. This does not authenticate a user or verify a
 * face; callers must persist successful checks and enforce this on the server.
 */
export const DEFAULT_FACE_DUTY_HOURS = 9;

/** End of today in the cafe's timezone (Asia/Manila, UTC+8 without DST). */
export function staffFaceOverrideUntil(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const day = ["year", "month", "day"]
    .map((type) => parts.find((part) => part.type === type)?.value)
    .join("-");
  return new Date(`${day}T24:00:00+08:00`).toISOString();
}

export function staffFaceCheckRequired({
  enrolled,
  verifiedAt,
  overrideUntil,
  dutyHours = DEFAULT_FACE_DUTY_HOURS,
  now = Date.now(),
}: {
  enrolled: boolean;
  verifiedAt: string | null;
  overrideUntil: string | null;
  dutyHours?: number;
  now?: number;
}): boolean {
  const override = overrideUntil ? Date.parse(overrideUntil) : NaN;
  if (Number.isFinite(override) && override > now) return false;
  // Without an override, an unenrolled staff member needs a registered face.
  if (!enrolled) return true;
  const verified = verifiedAt ? Date.parse(verifiedAt) : NaN;
  if (!Number.isFinite(verified) || verified > now) return true;
  if (!Number.isFinite(dutyHours) || dutyHours <= 0) return true;
  return now >= verified + dutyHours * 60 * 60 * 1000;
}
