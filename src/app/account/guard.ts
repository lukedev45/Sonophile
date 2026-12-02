export type AccountUser = Readonly<{
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
}>;

/**
 * Pure access guard for `/account`: redirects signed-out visitors to `/sign-in`
 * and returns the user profile when a session is present.
 */
export function resolveAccountAccess(
  session: Readonly<{ user: AccountUser }> | null,
  redirectTo: (path: string) => never,
): AccountUser {
  if (session === null) {
    redirectTo("/sign-in");
  }
  return session.user;
}
