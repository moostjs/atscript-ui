import { formatValidatorMessage, type TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { fieldText, isServedType } from "../i18n/model-texts";
import { getUiTexts, type UiT } from "../i18n/ui-texts";
import { AS_UI_MESSAGES } from "../messages";
import { META_LABEL } from "../shared/annotation-keys";
import { humanizePath } from "../shared/str";
import { amountErrors, propertyAt, type AmountFailure, type TErrorsOf } from "./amount";

/** What Atscript DB says itself, with the names of fields and tables. */
const NAMES_FIELDS = /^The combination of ".+" must be unique$/;
const NAMES_A_TABLE = /^(References|".+" reference) a non-existent record\b/;

/**
 * The `errors` a server answers with, as a form says them: `validatorErrorsToMap(serverErrors(
 * error.errors, { type: def.type, data }))`.
 *
 * - The numbers of amounts in the smallest unit: {@link amountErrors}.
 * - A unique key of several fields (code `UNIQUE`, `params.fields`) names their labels: "A record
 *   with this Title and Project already exists", not `The combination of "title", "projectId" must
 *   be unique`.
 * - So does a reference to a record that is not there (`FK_MISSING`): "This Customer does not
 *   exist", not `References a non-existent record in "customers"`. Where the database cannot tell
 *   which reference it is (`params.ambiguous`), the message stays.
 *
 * What says only when to ask again (`Retry-After` of a 429 or 503) is left out: it names no mistake
 * of the user, and its message is that of the whole error.
 *
 * A field the type does not have is left out. Where the server has worded the message itself, it
 * stays unless the app has a text of its own for our code (`UI_FORM_RECORD_EXISTS`,
 * `UI_FORM_NOT_FOUND`, `UI_FORM_NOT_FOUND_TOGETHER`). Any other error stays as it is.
 */
export function serverErrors<E extends AmountFailure>(errors: readonly E[], of: TErrorsOf): E[] {
  const texts = getUiTexts();
  const { type, t = texts.t, locale = texts.locale() } = of;
  const refused = errors.filter((error) => !isWaitAlone(error));
  return amountErrors(refused, of).map((error) => {
    const message = messageWithLabels(error, type, t, locale);
    return message === undefined ? error : { ...error, message };
  });
}

/** The client of Atscript DB makes such an entry of the header, with the message of the answer. */
const isWaitAlone = ({ path, code, params }: AmountFailure) =>
  !path && code === undefined && params?.retryAfter !== undefined;

function messageWithLabels(
  { code, custom, message, params }: AmountFailure,
  type: TAtscriptAnnotatedType,
  t: UiT,
  locale: string | undefined,
): string | undefined {
  const isUnique = code === "UNIQUE";
  if (custom || !(isUnique || code === "FK_MISSING")) return undefined;
  const names = params?.fields;
  if (!Array.isArray(names) || params?.ambiguous) return undefined;
  // "Value must be unique" at its one field says enough.
  if (isUnique && names.length < 2) return undefined;
  const labels = names.map((name) => labelAt(type, String(name), t)).filter((l) => l !== undefined);
  if (labels.length === 0) return undefined;
  const missing = labels.length > 1 ? "UI_FORM_NOT_FOUND_TOGETHER" : "UI_FORM_NOT_FOUND";
  const id = isUnique ? "UI_FORM_RECORD_EXISTS" : missing;
  const fields = joinWords(labels, locale);
  const english = formatValidatorMessage(AS_UI_MESSAGES[id], { fields });
  const said = t(id, { fields });
  if (said !== id && said !== english) return said;
  return (isUnique ? NAMES_FIELDS : NAMES_A_TABLE).test(message) ? english : undefined;
}

/** The label of the field at `path`, as a form shows it without `@ui.form.fn.label`. */
function labelAt(type: TAtscriptAnnotatedType, path: string, t: UiT): string | undefined {
  const prop = propertyAt(type, path)?.prop;
  if (!prop) return undefined;
  // The labels of a served type are translated.
  const label = fieldText(prop, META_LABEL, isServedType(type) ? undefined : t);
  // A package without the types of the annotations reads this source as well.
  return (label as string | undefined) || humanizePath(path);
}

/** `Title and Project`, in the language of the texts: English without a locale. */
function joinWords(words: string[], locale = "en"): string {
  try {
    return new Intl.ListFormat(locale, { type: "conjunction" }).format(words);
  } catch {
    return words.join(", "); // no valid language tag
  }
}
