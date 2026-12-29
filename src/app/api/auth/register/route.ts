import { registerCustomer, registerSchema } from "@/modules/auth/service";
import { setSessionCookie } from "@/modules/auth/session";
import { fail, ok } from "@/shared/utils/api-response";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.parse(body);
    const session = await registerCustomer(parsed);
    await setSessionCookie(session);
    return ok({ user: session }, 201);
  } catch (err) {
    return fail(err);
  }
}
