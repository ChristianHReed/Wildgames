/** a list of numbers by name, as another device told it */
export const nums = (o: unknown): Record<string, number> => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter((e): e is [string, number] => typeof e[1] === "number" && isFinite(e[1])));
