import { requireAdmin } from "@/lib/auth";
import { logActivity } from "@/lib/activityLog";
import { UserModel, verifyPassword } from "@/lib/models";
import { resetStaffFaceCheck, setStaffFaceOverride, staffFaceAccess } from "@/lib/staffFaceAccess";
import { staffFaceOverrideUntil } from "@/lib/staffFaceDuty";

async function target(request: Request, params: Promise<{ id: string }>) {
  const auth = await requireAdmin(request);
  if (auth.error || !auth.user) return { error: auth.error ?? Response.json({ error: "Administrator required." }, { status: 403 }) };
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) return { error: Response.json({ error: "Invalid account." }, { status: 400 }) };
  const user = await UserModel.byId(id);
  if (!user || user.role !== "staff") return { error: Response.json({ error: "Staff account not found." }, { status: 404 }) };
  return { user, admin: auth.user };
}

async function confirmAdminPassword(adminId: number, request: Request) {
  const body = await request.json().catch(() => null) as { confirmation_password?: unknown } | null;
  const password = body && typeof body.confirmation_password === "string" ? body.confirmation_password : "";
  if (!password) return Response.json({ error: "Enter your administrator password to continue.", success: false }, { status: 400 });
  const stored = await UserModel.passwordHashById(adminId);
  if (!verifyPassword(password, stored)) {
    return Response.json({ error: "The administrator password is incorrect.", success: false }, { status: 403 });
  }
  return null;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const result = await target(request, params);
  if (result.error) return result.error;
  const { enabled, required, enrolled, verifiedAt, expiresAt, overrideUntil } = await staffFaceAccess(result.user.id, true);
  return Response.json({ enabled, required, enrolled, verified_at: verifiedAt, expires_at: expiresAt, override_until: overrideUntil }, { headers: { "Cache-Control": "no-store, private" } });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const result = await target(request, params);
  if (result.error) return result.error;
  const confirmationError = await confirmAdminPassword(result.admin.id, request);
  if (confirmationError) return confirmationError;
  await setStaffFaceOverride(result.user.id, staffFaceOverrideUntil());
  logActivity(result.admin, { area: "Accounts", action: "account.face_check_override_granted", summary: "Allowed staff entry without face check for today", entity_type: "user", entity_id: result.user.id });
  return Response.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const result = await target(request, params);
  if (result.error) return result.error;
  const confirmationError = await confirmAdminPassword(result.admin.id, request);
  if (confirmationError) return confirmationError;
  if (await setStaffFaceOverride(result.user.id, null)) {
    logActivity(result.admin, { area: "Accounts", action: "account.face_check_override_revoked", summary: "Ended staff entry without face check", entity_type: "user", entity_id: result.user.id });
  }
  return Response.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const result = await target(request, params);
  if (result.error) return result.error;
  await resetStaffFaceCheck(result.user.id);
  logActivity(result.admin, { area: "Accounts", action: "account.face_check_reset", summary: "Required staff face verification again", entity_type: "user", entity_id: result.user.id });
  return Response.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
