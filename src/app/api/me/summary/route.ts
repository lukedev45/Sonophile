import { handleGetMeSummary } from "@/server/summary";

export async function GET(request: Request): Promise<Response> {
  return handleGetMeSummary(request);
}
