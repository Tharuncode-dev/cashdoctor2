export interface SupabaseEnvConfig {
  url: string;
  publishableKey: string;
  hadExtraPath: boolean;
  originalPath: string;
  invalidDomainTypo: boolean;
}

export function getSupabaseEnv(): SupabaseEnvConfig {
  const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  const rawKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "");

  let normalizedUrl = rawUrl;
  let hadExtraPath = false;
  let originalPath = "/";
  let invalidDomainTypo = false;

  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      originalPath = parsed.pathname;
      hadExtraPath = parsed.pathname !== "/" && parsed.pathname !== "";

      // Supabase project URL must be origin-only (strip accidental /rest/v1, /auth/v1, or trailing /)
      normalizedUrl = parsed.origin;

      if (hadExtraPath) {
        console.warn(
          "[CashDoctor Supabase Diagnostic] Stripped unexpected path from NEXT_PUBLIC_SUPABASE_URL:",
          { origin: parsed.origin, strippedPath: originalPath }
        );
      }

      if (/^[a-z0-9]{15,}\.supabase\.com$/i.test(parsed.hostname)) {
        invalidDomainTypo = true;
        const correctedOrigin = `${parsed.protocol}//${parsed.hostname.replace(/\.supabase\.com$/i, ".supabase.co")}${parsed.port ? `:${parsed.port}` : ""}`;
        console.warn(
          "[CashDoctor Supabase Diagnostic] Corrected .supabase.com typo to .supabase.co:",
          { fromHost: parsed.hostname, toOrigin: correctedOrigin }
        );
        normalizedUrl = correctedOrigin;
      }
    } catch {
      console.error("[CashDoctor Supabase Diagnostic] NEXT_PUBLIC_SUPABASE_URL is not a valid URL");
    }
  }

  return {
    url: normalizedUrl,
    publishableKey: rawKey,
    hadExtraPath,
    originalPath,
    invalidDomainTypo,
  };
}
