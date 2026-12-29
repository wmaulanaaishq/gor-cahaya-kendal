import { getCurrentUser } from "@/modules/auth/session";
import { ok } from "@/shared/utils/api-response";

export async function GET() {
  const user = await getCurrentUser();
  return ok({ user });
}
