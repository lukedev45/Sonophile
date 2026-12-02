import { handleDeleteAccount } from "@/server/account";

export async function DELETE(request: Request): Promise<Response> {
  return handleDeleteAccount(request);
}
