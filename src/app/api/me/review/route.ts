import { handleGetMeReview } from "@/server/review";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return handleGetMeReview(request);
}
