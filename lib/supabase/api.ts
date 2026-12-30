import { z } from "zod";

const STATUS = {
  bad_request: 400,
  not_signed_in: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
} as const;

const DEFAULT_MESSAGE: Record<keyof typeof STATUS, string> = {
  bad_request: "তথ্য ঠিক নেই। আবার দেখে পাঠান।",
  not_signed_in: "আগে লগইন করুন।",
  forbidden: "এই কাজের অনুমতি আপনার নেই।",
  not_found: "খুঁজে পাওয়া যায়নি।",
  conflict: "অবস্থা বদলে গেছে। পেজটি আবার লোড করুন।",
};

/** Throw this inside `handleRoute`. The message is shown to the user. */
export class ApiError extends Error {
  constructor(
    readonly code: keyof typeof STATUS,
    message: string = DEFAULT_MESSAGE[code],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const DATABASE_CODE: Record<string, keyof typeof STATUS> = {
  PT400: "bad_request",
  PT403: "forbidden",
  PT404: "not_found",
  PT409: "conflict",
  "23505": "conflict", // already exists
};

const errorResponse = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status });

/** Reads and checks a JSON body. A wrong body becomes a 400 answer. */
export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const body = await request.json().catch(() => undefined);
  const result = schema.safeParse(body);
  if (!result.success) throw new ApiError("bad_request");
  return result.data;
}

/** Wraps a route so that every error has the form `{ error: { code, message } }`. */
export function handleRoute<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      if (error instanceof ApiError) {
        return errorResponse(STATUS[error.code], error.code, error.message);
      }
      const { name, code } = (error ?? {}) as { name?: string; code?: string };
      const known = DATABASE_CODE[code ?? ""];
      if (known) return errorResponse(STATUS[known], known, DEFAULT_MESSAGE[known]);
      // Database messages can contain a private amount, so log only the kind.
      console.error("Route failed", { name, code });
      return errorResponse(500, "server_error", "সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।");
    }
  };
}
