import { handlePutMeGoal } from "@/server/goal";

export async function PUT(request: Request): Promise<Response> {
  return handlePutMeGoal(request);
}
