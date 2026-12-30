import "server-only";
import { createAdminClient } from "./admin";
import { ApiError } from "./api";

const HOURLY_LIMIT = { extract: 10, explain: 20 };

/**
 * Call this in a Gemini route after the `require...` helper and just before
 * asking Gemini. Throws a 409 when this user has asked too often.
 */
export async function limitGeminiRequests(userId: string, action: keyof typeof HOURLY_LIMIT) {
  const { data, error } = await createAdminClient().rpc("take_request", {
    p_user_id: userId,
    p_action: action,
    p_hourly_limit: HOURLY_LIMIT[action],
  });
  if (error) throw error;
  if (!data) throw new ApiError("conflict", "অনেকবার চেষ্টা করা হয়েছে। এক ঘণ্টা পরে আবার চেষ্টা করুন।");
}
