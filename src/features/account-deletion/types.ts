// ADR-0060 — shapes returned by the account-deletion flow.

/** 202 CHALLENGE_SENT: the OTP email was sent; drives the code screen. */
export type DeletionChallenge = {
  maskedEmail: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
  resendsRemaining: number;
};

/** 202 DELETION_PENDING: the account is scheduled for deletion after the grace window. */
export type DeletionPending = {
  /** UTC timestamp; render in the viewer's local timezone. */
  scheduledFor: string;
  gracePeriodDays: number;
};
