/** Joins the case with this invite. Gives the page to open, or an error to show. */
export async function acceptInvite(token: string): Promise<{ next: string } | { error: string }> {
  try {
    const response = await fetch("/api/invites/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (response.ok) return { next: `/cases/${(await response.json()).caseId}` };
    if (response.status === 404) return { error: "লিংকটি ঠিক নেই। মধ্যস্থতাকারীর কাছে সঠিক লিংকটি চান।" };
    if (response.status === 409) return { error: "এই লিংক আগে ব্যবহার করা হয়েছে, অথবা আপনি এই কেসে আগেই যোগ দিয়েছেন।" };
    if (response.status === 403) return { error: "মধ্যস্থতাকারী নিজে উত্তরাধিকারী হিসেবে যোগ দিতে পারেন না।" };
  } catch {
    // Falls through to the message below.
  }
  return { error: "সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।" };
}
