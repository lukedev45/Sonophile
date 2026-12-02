"use client";

import { magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/**
 * Browser-side Better Auth client. Uses the current origin automatically so no
 * build-time public URL variable is needed.
 */
export const authClient = createAuthClient({
  plugins: [magicLinkClient()],
});
