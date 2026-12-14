export type LoginPayload = {
  email: string;
  password: string;
};

export type RegisterPayload = {
  username: string;
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
  preferredCurrency?: string;
  timezone?: string;
};

export type ForgotPasswordPayload = {
  email: string;
  /** Locale drives the language of the reset email and its link path. */
  locale?: string;
};

export type ResetPasswordPayload = {
  /** Single-use token from the email link; never persisted or logged client-side. */
  token: string;
  newPassword: string;
};

export type JwtResponse = {
  accessToken: string;
  refreshToken: string;
};

export type UserResponse = {
  id?: string;
  username?: string;
  email?: string;
};
