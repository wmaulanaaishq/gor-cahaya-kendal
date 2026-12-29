import { loginSchema, loginUser } from "@/modules/auth/service";
import { setSessionCookie } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.parse(body);
    const session = await loginUser(parsed);
    await setSessionCookie(session);
    return ok({ user: session });
  } catch (err) {
    return fail(err);
  }
}
