"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { clearAiConfigCache } from "@/lib/ai/config";
import { pool } from "@/lib/db";

/** Revalidate the live public knowledge views without writing content or changing permissions. */
export async function refreshAiKnowledgeAction(): Promise<void> {
  await requirePermission("settings.manage");
  revalidatePath("/", "layout");
  revalidatePath("/admin/ai");
}

function limitValue(formData: FormData, name: string, fallback: number | null, max: number): number | null {
  const raw = String(formData.get(name) ?? "").trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > max) throw new Error("AI_QUOTA_INVALID");
  return value;
}

export async function updateAiSettingsAction(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.manage");
  const enabled = formData.get("enabled") === "on" ? 1 : 0;
  const guest = limitValue(formData, "guest_daily_limit", 15, 100000);
  const member = limitValue(formData, "member_daily_limit", 100, 100000);
  const admin = formData.get("admin_unlimited") === "on" ? null : limitValue(formData, "admin_daily_limit", null, 100000);
  const system = limitValue(formData, "system_daily_limit", 1000, 1000000);
  const model = String(formData.get("model") ?? "").trim().slice(0, 120) || "gemini-3.5-flash-lite";
  const allowedModels = new Set(["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-3.8-flash"]);
  if (!allowedModels.has(model)) throw new Error("AI_MODEL_NOT_ALLOWED");
  try {
    await pool.execute(
      `INSERT INTO ai_assistant_settings (singleton_id, enabled, provider, model, guest_daily_limit, member_daily_limit, admin_daily_limit, system_daily_limit, updated_by)
       VALUES (1, ?, 'gemini', ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE enabled=VALUES(enabled), provider='gemini', model=VALUES(model), guest_daily_limit=VALUES(guest_daily_limit), member_daily_limit=VALUES(member_daily_limit), admin_daily_limit=VALUES(admin_daily_limit), system_daily_limit=VALUES(system_daily_limit), updated_by=VALUES(updated_by)`,
      [enabled, model, guest, member, admin, system, actor.id],
    );
    clearAiConfigCache();
  } catch { throw new Error("AI_SETTINGS_SCHEMA_NOT_READY"); }
}
