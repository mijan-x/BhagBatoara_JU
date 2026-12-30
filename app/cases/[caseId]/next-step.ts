import type { CaseStatus, RoundStatus } from "@/lib/contracts";

/** What this person should do now. `link` is a page inside the case. */
export type NextStep = {
  text: string;
  action?: { label: string; link: "heirs" | "assets" | "values" | "options" | "vote" | "summary" } | "start_round";
};

export type Situation = {
  status: CaseStatus;
  isMediator: boolean;
  heirs: { name: string; hasShare: boolean; confirmed: boolean }[];
  /** The signed-in heir. Null for the mediator. */
  own: { hasShare: boolean; confirmed: boolean; valuesSaved: boolean; voted: boolean } | null;
  assets: { total: number; unconfirmed: number };
  round: { status: RoundStatus; number: number } | null;
};

export function nextStep({ status, isMediator, heirs, own, assets, round }: Situation): NextStep {
  if (status === "stopped") {
    return { text: "কেসটি বন্ধ করা হয়েছে। একজন আইনজীবীর পরামর্শ নিন।" };
  }
  if (status === "agreed") {
    return {
      text: "সবাই একই ভাগ মেনে নিয়েছেন। এটি নিবন্ধিত দলিল নয়, তাই একজন আইনজীবীর কাছে যান।",
      action: { label: "চূড়ান্ত সারসংক্ষেপ দেখুন", link: "summary" },
    };
  }

  // An heir can still confirm after round one has started, and must.
  if (own?.hasShare && !own.confirmed) {
    return { text: "আপনার অংশ দেখে নিশ্চিত করুন।", action: { label: "আমার অংশ দেখুন", link: "heirs" } };
  }

  if (!round) {
    const sharesSet = heirs.every((h) => h.hasShare);
    const waiting = heirs.filter((h) => !h.confirmed).map((h) => h.name);
    if (!sharesSet) {
      return isMediator
        ? { text: "প্রথমে কে কত অংশ পাবেন তা ঠিক করুন।", action: { label: "অংশ ঠিক করুন", link: "heirs" } }
        : { text: "মধ্যস্থতাকারী অংশ ঠিক করছেন। এর মধ্যে সম্পত্তির তালিকা দেখতে পারেন।", action: { label: "সম্পত্তি দেখুন", link: "assets" } };
    }
    if (assets.total === 0) {
      return { text: "যেসব সম্পত্তি ভাগ হবে, সেগুলো যোগ করুন।", action: { label: "সম্পত্তি যোগ করুন", link: "assets" } };
    }
    if (assets.unconfirmed > 0) {
      return { text: "সম্পত্তির তথ্য দেখে নিশ্চিত করুন।", action: { label: "সম্পত্তি দেখুন", link: "assets" } };
    }
    if (waiting.length > 0) {
      return { text: `এঁদের অংশ নিশ্চিত করা বাকি: ${waiting.join(", ")}।` };
    }
    return isMediator
      ? { text: "সব প্রস্তুত। এবার উত্তরাধিকারীরা নিজেদের দাম দিতে পারবেন।", action: "start_round" }
      : { text: "সব প্রস্তুত। মধ্যস্থতাকারী প্রথম রাউন্ড শুরু করবেন।" };
  }

  if (round.status === "open") {
    if (isMediator) {
      return { text: "উত্তরাধিকারীরা দাম দিচ্ছেন। সবাই দিলে আপনি ভাগ বের করতে পারবেন।", action: { label: "কারা দিয়েছেন দেখুন", link: "options" } };
    }
    return own?.valuesSaved
      ? { text: "আপনার দাম সেভ হয়েছে। বাকিদের জন্য অপেক্ষা করুন।", action: { label: "আমার দাম দেখুন বা বদলান", link: "values" } }
      : {
          text: round.number > 1
            ? "আগের ভাগে আপত্তি এসেছে, তাই নতুন রাউন্ড শুরু হয়েছে। আবার আপনার দাম দিন।"
            : "প্রতিটি সম্পত্তির দাম আপনার কাছে কত, তা গোপনে জানান।",
          action: { label: "আমার দাম দিন", link: "values" },
        };
  }
  if (round.status === "locked") {
    return isMediator
      ? { text: "দুটি ভাগ তুলনা করুন। পরিবারের সঙ্গে কথা বলে একটি ভোটে দিন।", action: { label: "ভাগ তুলনা করুন", link: "options" } }
      : { text: "ভাগ পাওয়া গেছে। দেখে পরিবারের সঙ্গে কথা বলুন।", action: { label: "ভাগ তুলনা করুন", link: "options" } };
  }
  return !isMediator && !own?.voted
    ? { text: "একটি ভাগের ওপর ভোট চলছে। আপনার মত জানান।", action: { label: "ভোট দিন", link: "vote" } }
    : { text: "ভোট চলছে। বাকিদের জন্য অপেক্ষা করুন।", action: { label: "ভোটের অবস্থা দেখুন", link: "vote" } };
}
