import { readCommitSha } from "@/lib/commit-sha";

// The deploy check polls this endpoint for the new commit, so no cache (in
// particular Cloudflare's, in front of the site) may ever answer for it.
const headers = { "Cache-Control": "no-store" };

// Without Cache Components, Next.js does not cache route handlers, so this runs
// on every request and reads COMMIT_SHA from the running container, not from
// the build. That keeps the commit out of the image's cached build layers.
export function GET(): Response {
  try {
    return Response.json(
      { status: "ok", commit: readCommitSha(process.env) },
      { headers },
    );
  } catch (error) {
    // The details go to the server log, not to the public response.
    console.error("Health check failed:", error);
    return Response.json({ status: "error" }, { status: 500, headers });
  }
}
