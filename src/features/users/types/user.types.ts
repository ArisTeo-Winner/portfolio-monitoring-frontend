export type UserResponse = {
  username: string | null;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phoneNumber: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  dateOfBirth: string | null;
  active: boolean;
  // Email verification state (contract 2026-12-17). Optional so a backend that
  // predates the field reads as "unknown" (undefined) and the banner stays
  // hidden — it only shows on an explicit `false`.
  emailVerified?: boolean;
  createdAt: string;
  preferredCurrency: string;
  timezone: string;
};
