import { formatValidatorMessage, type TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { fieldText, isServedType } from "../i18n/model-texts";
import { getUiTexts, type UiT } from "../i18n/ui-texts";
import { AS_UI_MESSAGES } from "../messages";
import { META_LABEL } from "../shared/annotation-keys";
import { humanizePath } from "../shared/str";
import { amountErrors, propertyAt, type AmountFailure, type TErrorsOf } from "./amount";

const TAKEN = "UI_FORM_RECORD_EXISTS";
/** What Atscript DB says of a unique key of several fields, with the names of the fields. */
const NAMES_THE_FIELDS = /^The combination of ".+" must be unique$/;

/**
 * The `errors` a server answers with, as a form says them: `validatorErrorsToMap(serverErrors(
 * error.errors, { type: def.type, data }))`.
 *
 * - The numbers of amounts in the smallest unit: {@link amountErrors}.
 * - A unique key of several fields (code `UNIQUE`, `params.fields`) names their labels: "A record
 *   with this Title and Project already exists", not `The combination of "title", "projectId" must
 *   be unique`. A field the type does not have is left out. Where the server has worded the
 *   message itself, it stays unless the app has a text for `UI_FORM_RECORD_EXISTS`.
 *
 * Any other error stays as it is.
 */
export function serverErrors<E extends AmountFailure>(errors: readonly E[], of: TErrorsOf): E[] {
  const texts = getUiTexts();
  const { type, t = texts.t, locale = texts.locale() } = of;
  return amountErrors(errors, of).map((error) => {
    const message = takenMessage(error, type, t, locale);
    return message === undefined ? error : { ...error, message };
  });
}

function takenMessage(
  { code, custom, message, params }: AmountFailure,
  type: TAtscriptAnnotatedType,
  t: UiT,
  locale: string | undefined,
): string | undefined {
  const names = params?.fields;
  if (custom || code !== "UNIQUE" || !Array.isArray(names) || names.length < 2) return undefined;
  const labels = names.map((name) => labelAt(type, String(name), t)).filter((l) => l !== undefined);
  if (labels.length === 0) return undefined;
  const fields = joinWords(labels, locale);
  const english = formatValidatorMessage(AS_UI_MESSAGES[TAKEN], { fields });
  const said = t(TAKEN, { fields });
  const own = said === TAKEN || said === english ? undefined : said;
  return own ?? (NAMES_THE_FIELDS.test(message) ? english : undefined);
}

/** The label of the field at `path`, as a form shows it without `@ui.form.fn.label`. */
function labelAt(type: TAtscriptAnnotatedType, path: string, t: UiT): string | undefined {
  const prop = propertyAt(type, path)?.prop;
  if (!prop) return undefined;
  // The labels of a served type are translated.
  return fieldText(prop, META_LABEL, isServedType(type) ? undefined : t) || humanizePath(path);
}

/** `Title and Project`, in the language of the texts: English without a locale. */
function joinWords(words: string[], locale = "en"): string {
  try {
    return new Intl.ListFormat(locale, { type: "conjunction" }).format(words);
  } catch {
    return words.join(", "); // no valid language tag
  }
}
