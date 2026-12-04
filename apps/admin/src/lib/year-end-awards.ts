/** Yearly rules are configured and revoked through their dedicated workflow. */
export function isYearEndAward(conditions: unknown): boolean {
  return Boolean(
    conditions &&
    typeof conditions === "object" &&
    Object.prototype.hasOwnProperty.call(conditions, "yearEndAward"),
  );
}
