import { handlePostAttempts } from "@/server/attempts";

export async function POST(request: Request): Promise<Response> {
  return handlePostAttempts(request);
}
