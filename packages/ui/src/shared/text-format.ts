import type { TAtscriptAnnotatedType, TAtscriptTypeFinal } from "@atscript/typescript/utils";
import { soleValueMember } from "../form/db-column";
import { dateTypeOfTags } from "../form/field-type";
import type { ColumnDef } from "../table/types";
import { utcDay } from "./to-date";

/** The tags of the primitives for which databases have a type of their own. */
const FORMATS = ["uuid", "date", "day", "isoDate", "ipv4", "ipv6", "ip", "objectId"];

/** The format of a field; `undefined` for any other text, one with a pattern of the app included. */
export function formatOf(prop: TAtscriptAnnotatedType): ColumnDef["format"] {
  const type = (soleValueMember(prop) ?? prop).type as Partial<TAtscriptTypeFinal>;
  const tags = type.tags as ReadonlySet<string> | undefined;
  const format = FORMATS.find((tag) => tags?.has(tag));
  if (!format) return undefined;
  const isDate = dateTypeOfTags(tags) !== undefined;
  return {
    read(text) {
      const value = text.trim();
      if (!prop.validator().validate(value, true)) return undefined;
      return isDate && !isRealDate(value) ? undefined : value;
    },
    // MongoDB keeps it as an ObjectId.
    ...(format === "objectId" && { noPatterns: true }),
  };
}

/** The pattern of `string.date` takes `2026-02-30`, and spellings only a text column holds. */
function isRealDate(value: string): boolean {
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return !!day && !!utcDay(+day[1]!, +day[2]!, +day[3]!) && !Number.isNaN(Date.parse(value));
}
