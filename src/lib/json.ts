/** Make pg/Date/numeric values safe for NextResponse.json. */
export function jsonSafe<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, v) => {
      if (typeof v === "bigint") return v.toString();
      return v;
    }),
  ) as T;
}
