import { handleExportAccount } from "@/server/account";

export async function GET(request: Request): Promise<Response> {
  return handleExportAccount(request);
}
