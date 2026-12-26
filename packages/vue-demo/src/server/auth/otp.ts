import { ONLINE } from "../../online";

/** The code that would go out by mail. Online nobody can read the console, so it is always the same. */
export const newOtp = (): string =>
  ONLINE ? "000000" : String(Math.floor(100000 + Math.random() * 900000));
