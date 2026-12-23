import type { Refused } from "../../../react-form/src/__tests__/types-program";
import type { AsWfFinishProps, AsWfFormProps, AsWfRootProps, UseWfFormOptions } from "../index";

export type Options = Refused<UseWfFormOptions>;
export type Form = Refused<AsWfFormProps>;
export type Root = Refused<AsWfRootProps>;
export type Finish = Refused<AsWfFinishProps>;
/** That the check finds one. */
export type Control = Refused<{ a?: string; b?: string | undefined; c: string }>;
