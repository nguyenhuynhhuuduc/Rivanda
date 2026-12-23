import type { RowDataPacket } from "mysql2";
import { pool } from "@/lib/db";

export type AiProviderName = "gemini" | "openai";
export type AiRole = "guest" | "member" | "admin";

export type AiConfig = {
  enabled: boolean;
  provider: AiProviderName;
  model: string;
  maxOutputTokens: number;
  dailyGuestLimit: number;
  dailyMemberLimit: number;
  dailyAdminLimit: number | null;
  dailySystemLimit: number | null;
  apiKeyConfigured: boolean;
  source: "env" | "database";
  settingsAvailable: boolean;
};

function positiveInt(value: string | undefined, fallback: number, max: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
}

export function aiConfig(): AiConfig {
  const provider = process.env.AI_PROVIDER === "openai" ? "openai" : "gemini";
  const key = provider === "openai" ? process.env.OPENAI_API_KEY : process.env.GEMINI_API_KEY;
  const qaUnlimited = process.env.APP_ENV === "qa" || process.env.APP_ENV === "full-qa";
  return {
    enabled: process.env.AI_ENABLED === "true",
    provider,
    model: process.env.AI_MODEL?.trim() || (provider === "gemini" ? "gemini-3.5-flash-lite" : "gpt-4o-mini"),
    maxOutputTokens: positiveInt(process.env.AI_MAX_OUTPUT_TOKENS, 600, 1200),
    dailyGuestLimit: qaUnlimited ? 0 : positiveInt(process.env.AI_GUEST_DAILY_LIMIT ?? process.env.AI_DAILY_LIMIT, 15, 1000),
    dailyMemberLimit: qaUnlimited ? 0 : positiveInt(process.env.AI_MEMBER_DAILY_LIMIT, 100, 5000),
    dailyAdminLimit: null,
    dailySystemLimit: qaUnlimited ? null : positiveInt(process.env.AI_SYSTEM_DAILY_LIMIT, 1000, 100000),
    apiKeyConfigured: typeof key === "string" && key.trim().length >= 20,
    source: "env",
    settingsAvailable: false,
  };
}

let cachedDatabaseConfig: { expiresAt: number; config: AiConfig } | null = null;

export async function getAiConfig(): Promise<AiConfig> {
  const base = aiConfig();
  if (cachedDatabaseConfig && cachedDatabaseConfig.expiresAt > Date.now()) return cachedDatabaseConfig.config;
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT enabled, provider, model, guest_daily_limit, member_daily_limit, admin_daily_limit, system_daily_limit FROM ai_assistant_settings WHERE singleton_id=1 LIMIT 1",
    );
    const row = rows[0];
    if (!row) {
      const availableConfig = { ...base, settingsAvailable: true };
      cachedDatabaseConfig = { expiresAt: Date.now() + 5_000, config: availableConfig };
      return availableConfig;
    }
    const provider: AiProviderName = row.provider === "openai" ? "openai" : "gemini";
    const key = provider === "openai" ? process.env.OPENAI_API_KEY : process.env.GEMINI_API_KEY;
    const qaUnlimited = process.env.APP_ENV === "qa" || process.env.APP_ENV === "full-qa";
    const config: AiConfig = {
      ...base,
      enabled: Number(row.enabled) === 1,
      provider,
      model: typeof row.model === "string" && row.model.trim() ? row.model.trim() : base.model,
      dailyGuestLimit: qaUnlimited ? 0 : Math.max(1, Number(row.guest_daily_limit) || base.dailyGuestLimit),
      dailyMemberLimit: qaUnlimited ? 0 : Math.max(1, Number(row.member_daily_limit) || base.dailyMemberLimit),
      dailyAdminLimit: qaUnlimited || row.admin_daily_limit === null ? null : Math.max(1, Number(row.admin_daily_limit) || 1),
      dailySystemLimit: qaUnlimited || row.system_daily_limit === null ? null : Math.max(1, Number(row.system_daily_limit) || base.dailySystemLimit || 1000),
      apiKeyConfigured: typeof key === "string" && key.trim().length >= 20,
      source: "database",
      settingsAvailable: true,
    };
    cachedDatabaseConfig = { expiresAt: Date.now() + 5_000, config };
    return config;
  } catch {
    return base;
  }
}

export function clearAiConfigCache(): void { cachedDatabaseConfig = null; }

export async function aiUsageStats(): Promise<{ available: boolean; attempts: number; successes: number }> {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         CASE WHEN SUM(CASE WHEN subject_kind='system' THEN 1 ELSE 0 END) > 0
           THEN COALESCE(SUM(CASE WHEN subject_kind='system' THEN request_count ELSE 0 END), 0)
           ELSE COALESCE(SUM(CASE WHEN subject_kind<>'system' THEN request_count ELSE 0 END), 0)
         END AS attempts,
         CASE WHEN SUM(CASE WHEN subject_kind='system' THEN 1 ELSE 0 END) > 0
           THEN COALESCE(SUM(CASE WHEN subject_kind='system' THEN success_count ELSE 0 END), 0)
           ELSE COALESCE(SUM(CASE WHEN subject_kind<>'system' THEN success_count ELSE 0 END), 0)
         END AS successes
       FROM ai_usage_buckets WHERE bucket_date=UTC_DATE()`,
    );
    return { available: true, attempts: Number(rows[0]?.attempts ?? 0), successes: Number(rows[0]?.successes ?? 0) };
  } catch { return { available: false, attempts: 0, successes: 0 }; }
}

export function aiReadiness(config: AiConfig = aiConfig()): { ready: boolean; reason?: "disabled" | "missing_key" } {
  if (!config.enabled) return { ready: false, reason: "disabled" };
  if (!config.apiKeyConfigured) return { ready: false, reason: "missing_key" };
  return { ready: true };
}
