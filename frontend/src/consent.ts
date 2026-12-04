import type { User } from "./api";

/** O app só libera o uso depois de aceitar a versão vigente dos termos e da política. */
export function needsConsent(user: User) {
  return (
    !user.consentAt ||
    user.acceptedTermsVersion !== user.termsVersion ||
    user.acceptedPrivacyVersion !== user.privacyVersion
  );
}
