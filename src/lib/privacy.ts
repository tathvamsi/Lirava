/** Version of the notice presented at account creation. Bump when the purposes or categories change materially. */
export const PRIVACY_NOTICE_VERSION = "2026-11" as const;

export const CONSENT_PURPOSES = [
  "account_and_authentication",
  "legal_ai_workspace",
  "security_and_support",
] as const;

export function isConsentVersion(value: unknown): value is typeof PRIVACY_NOTICE_VERSION {
  return value === PRIVACY_NOTICE_VERSION;
}
