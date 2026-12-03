import { handleGetProgress } from "@/server/attempts";

export async function GET(request: Request): Promise<Response> {
  return handleGetProgress(request);
}
