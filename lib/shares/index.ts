import { MAX_HEIRS, type Relation } from "@/lib/contracts";
import { sharesAddUpToOne, simplify, type Fraction } from "./fraction";

export { sharesAddUpToOne, type Fraction } from "./fraction";
export { checkPrecheck, type Precheck, type PrecheckResult } from "./precheck";

/** Facts that the list of heirs does not show. */
export type FamilyFacts = {
  muslimFamily: boolean;
  livingParentOrGrandparent: boolean;
  /** Such grandchildren can inherit too (Muslim Family Laws Ordinance 1961, section 4). */
  childDiedLeavingChildren: boolean;
};

/**
 * Shares in the same order as `relations`, or null when the simple rule does
 * not cover the family. Then an expert must confirm manual shares.
 */
export function calculateShares(relations: Relation[], facts: FamilyFacts): Fraction[] | null {
  const count = (relation: Relation) => relations.filter((r) => r === relation).length;
  const sons = count("son");
  const covered =
    facts.muslimFamily &&
    !facts.livingParentOrGrandparent &&
    !facts.childDiedLeavingChildren &&
    relations.length <= MAX_HEIRS &&
    count("wife") + count("husband") === 1 &&
    sons >= 1 &&
    count("other") === 0;
  if (!covered) return null;

  const spouseDen = count("wife") === 1 ? 8 : 4;
  // The children share (spouseDen - 1) / spouseDen. A son takes two parts, a daughter one.
  const den = spouseDen * (2 * sons + count("daughter"));
  return relations.map((relation) => {
    if (relation === "son") return simplify({ num: 2 * (spouseDen - 1), den });
    if (relation === "daughter") return simplify({ num: spouseDen - 1, den });
    return { num: 1, den: spouseDen };
  });
}

/** The same shares in simplest form, or null when they do not make exactly one whole. */
export function checkManualShares(shares: Fraction[]): Fraction[] | null {
  if (shares.length > MAX_HEIRS || !sharesAddUpToOne(shares)) return null;
  return shares.map(simplify);
}
