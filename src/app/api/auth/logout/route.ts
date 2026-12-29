import { clearSessionCookie } from "@/modules/auth/session";
import { ok } from "@/shared/utils/api-response";

export async function POST() {
  await clearSessionCookie();
  return ok({ loggedOut: true });
}
