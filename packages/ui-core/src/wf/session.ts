import type { FormDef, UiT, UiTexts } from "@atscript/ui";
import {
  DEV,
  deserializeServedType,
  formPayload,
  getDeclaredFormAction,
  getFormValidator,
} from "@atscript/ui";
import { AS_UI_MESSAGES } from "@atscript/ui/messages";
import type { TSerializedAnnotatedType } from "@atscript/typescript/utils";
import { createAsFormDef } from "../form/create-as-form-def";
import { isSameForm } from "../form/same-form";
import { isUnsure, isWithoutAnswer } from "../network";
import { ref, shallowRef, toRaw, type Ref, type ShallowRef, type Unit } from "../reactivity";
import type { WfFinished } from "./finish-types";
import { sessionRunEntry, type SessionRun } from "./session-run";
import { askServer, askServerOnce, type WfAnswer } from "./session-share";

/**
 * A status with its own friendly text (`UI_WF_STATUS_<status>`: client errors
 * that map to specific user actions, server errors generic but human), else a
 * generic one.
 */
function friendlyMessageForStatus(status: number, t: UiT): string {
  const code = `UI_WF_STATUS_${status}`;
  if (Object.hasOwn(AS_UI_MESSAGES, code)) return t(code);
  if (status >= 500) return t("UI_WF_STATUS_500");
  if (status >= 400) return t("UI_WF_REQUEST_FAILED");
  return t("UI_WF_UNEXPECTED_RESPONSE");
}

/**
 * Whether an answer is of a proxy that has nobody behind it: a 502, 503 or 504 without a word. To the
 * user and to the run that is no answer. One that says when to come again knows of a server.
 */
function isOfNobody(res: Response, data: unknown, tokenName: string): boolean {
  const answer = data as Record<string, unknown> | null;
  if (answer?.message || answer?.error || answer?.[tokenName]) return false;
  // `fetch` of an app may give no headers.
  return (
    isUnsure({ status: res.status, errors: answer?.errors }) && !res.headers?.get("Retry-After")
  );
}

/** For such an answer. An app that has words for the status, and none for a missing answer, keeps them. */
function messageOfNobody(status: number, t: UiT): string {
  const noAnswer = t("UI_OFFLINE_NOT_SENT");
  const friendly = friendlyMessageForStatus(status, t);
  const english: Readonly<Record<string, string>> = AS_UI_MESSAGES;
  return noAnswer === english.UI_OFFLINE_NOT_SENT && friendly !== english[`UI_WF_STATUS_${status}`]
    ? friendly
    : noAnswer;
}

/** The `$i18n` texts a form schema in an answer carries (`inputRequired.payload.$i18n`). */
function servedTexts(data: unknown): unknown {
  const ir = (data as { inputRequired?: { payload?: { $i18n?: unknown } } } | null)?.inputRequired;
  return ir?.payload?.$i18n;
}

/** What the session reads off an app's Vue Router (`$router`), without depending on it. */
export interface RouterLike {
  currentRoute?: {
    value?: { matched?: ReadonlyArray<{ path?: string }>; params?: Record<string, unknown> };
  };
}

/**
 * A route pattern with its params filled in (`/projects/:id/setup` →
 * `/projects/42/setup`), leaving out a param that holds the link, so the page
 * stays the same when the link leaves the URL (`/invite/:token?` → `/invite`).
 */
function fillRoutePattern(
  pattern: string,
  params: Record<string, unknown>,
  link: string | undefined,
): string {
  const filled = pattern.replace(/:(\w+)(?:\([^)]*\))?[?*+]?/g, (_, name: string) => {
    const value = params[name];
    const text = Array.isArray(value) ? value.join("/") : typeof value === "string" ? value : "";
    return text === link ? "" : text;
  });
  return filled.replace(/\/{2,}/g, "/").replace(/(.)\/$/, "$1");
}

export interface UseWfFormOptions {
  /** HTTP endpoint for the workflow trigger (e.g., '/api/auth/flow') */
  path: string;
  /** Workflow ID to start (e.g., 'auth/login') */
  name: string;
  /**
   * Start data of a new run. Sent as the start request's `input.formData` (the
   * workflow protocol envelope), so the start step reads it with
   * `useWfState().input().formData` — or validated, with unknown keys stripped,
   * via `useAtscriptWf(Form).resolveInput()`. A start that resumes a run (it has
   * a token: `initialToken`, the URL's, a saved run's) goes out without it: the
   * server would take it as the answer to the step that waits. Only a retry of a new
   * run whose first step failed has it again. To answer that
   * step from code, await `start()`, then call `submit(data)`. With cookie
   * transport the client cannot see whether the cookie holds a run: a start
   * without a link always has it.
   */
  input?: Record<string, unknown>;
  /**
   * How to transport the workflow state token.
   * - 'body' (default): token travels in request/response JSON body
   * - 'cookie': token travels via Set-Cookie / Cookie headers
   * - 'query': token is read from URL query params (for email magic links)
   */
  tokenTransport?: "body" | "cookie" | "query";
  /** Token parameter name (default: 'wfs') */
  tokenName?: string;
  /** Workflow ID parameter name (default: 'wfid') */
  wfidName?: string;
  /**
   * Options for `fetch` (headers, credentials, …), read at each request: a
   * header that changes, such as a renewed access token, goes out with the next
   * one. A request carries the app's locale as `Accept-Language`, unless these
   * headers set one.
   */
  fetchOptions?: RequestInit;
  /**
   * Your own `fetch`, for example one that renews an access token or reports
   * failed requests. Default: `globalThis.fetch`.
   */
  fetch?: typeof fetch;
  /** Starts the workflow when the component is on the page. Default `true`; else call `start()`. */
  autoStart?: boolean;
  /**
   * Pre-existing workflow state token to resume from. Use when the token lives
   * outside `window.location.search` — e.g. in a path param of a route
   * (`/invite/:token`) or pulled from app state. Included in the first request
   * so the server resumes the paused workflow instead of starting a new one;
   * that request goes out without `input`.
   * Takes precedence over `tokenTransport: "query"` auto-detection. `start()`
   * sends it until a request carrying it is answered, or after its value
   * changes; otherwise the run's current token (none once the run is over).
   */
  initialToken?: string;
  /**
   * `"session"`: keep the run's token in this tab's `sessionStorage` (one entry
   * per workflow, `{ link, token, pending? }`), so a reload resumes the run while the
   * token stays out of the URL and the history. The saved token wins over no
   * link or the same link; a different link starts from itself. A saved run that
   * turns out dead at the start gives way to the link, sent once by itself. The
   * entry is written on every token change and removed when the run is over or
   * dead (`expired`); storage errors leave the run
   * in memory and the link in the URL. With cookie transport nothing is stored
   * (the cookie survives a reload): only the link is dropped. Off by default.
   */
  persistToken?: "session";
  /**
   * `sessionStorage` key for `persistToken`. Default `wf:<page>:<name>`. The page
   * is the path of the app's route, where the framework lets the form read it,
   * without the param that holds the link (`/projects/42/setup`, `/invite`); else
   * `location.pathname`, which cannot tell a link in the path apart (set the key
   * there). Set it also for two runs of one workflow on a page.
   */
  persistTokenKey?: string;
  /**
   * Called once the link (`initialToken`, or the URL's with `tokenTransport:
   * "query"`) is no longer needed: the server has answered it and the run is
   * held elsewhere (the saved entry with `persistToken`, the cookie after a
   * successful answer or a `410`). Once per link. Remove the link from the URL
   * here, with your router and without a new entry in the history.
   */
  onLinkUsed?: () => void;
}

/** A failed round-trip. */
export interface WfFormError {
  /** Text to show: the answer's `message` (or `error`), else a friendly text for the status. */
  message: string;
  /** HTTP status of a refused request (absent for a network error). */
  status?: number;
  /** The answer's machine-readable `code`, when it has one (e.g. a step's own refusal code). */
  code?: string;
  /** The parsed JSON body of a refused request (`code`, `params`, …), when it has one. */
  body?: unknown;
}

/**
 * A `{ error }` answer as a `WfFormError`: a string is the message; an
 * object keeps its `message` / `status` / `code` and is the `body`.
 */
function bodyError(raw: unknown, t: UiT): WfFormError {
  if (typeof raw === "string") return { message: raw };
  const body =
    typeof raw === "object" && raw !== null
      ? (raw as { message?: unknown; status?: unknown; code?: unknown })
      : undefined;
  const status = typeof body?.status === "number" ? body.status : undefined;
  const failed: WfFormError = {
    message:
      typeof body?.message === "string"
        ? body.message
        : status !== undefined
          ? friendlyMessageForStatus(status, t)
          : t("UI_WF_REQUEST_FAILED"),
  };
  if (status !== undefined) failed.status = status;
  if (typeof body?.code === "string") failed.code = body.code;
  if (body) failed.body = body;
  return failed;
}

export interface UseWfFormReturn {
  formDef: ShallowRef<FormDef | null>;
  formData: ShallowRef<Record<string, unknown> | null>;
  formContext: ShallowRef<Record<string, unknown>>;
  errors: ShallowRef<Record<string, string>>;
  /**
   * Increments with each other form schema: the key of the step's form, which remounts it. Not for
   * the same step sent back with errors in another language: its form stays, with what the user
   * filled in.
   */
  formKey: Ref<number>;
  loading: Ref<boolean>;
  finished: Ref<boolean>;
  response: ShallowRef<unknown>;
  /** Typed envelope on finish — null while running, on outlet pause, or before first response. */
  finishedPayload: ShallowRef<WfFinished | null>;
  error: ShallowRef<unknown>;
  /**
   * The run is dead: the server answered `410` with no token to go on with (or,
   * to a submit or an action, that the request had none: `WF_MISSING`). Its
   * token, saved entry and form are gone; `error` holds the answer. `submit` and
   * the actions send nothing until `restart()`. When the request before it with
   * the same token got no answer (aborted, a reload, a network error), the server
   * may still be at work on that one: the first `410` is then a plain error.
   */
  expired: Ref<boolean>;
  /**
   * The state token the next request sends: the start token (with
   * `persistToken` the saved run's, else `initialToken` or the URL's with
   * `tokenTransport: "query"`), then each answer's `wfs` —
   * refused answers included. `undefined` once the run is over for this client:
   * a finish, an outlet pause whose answer carries no `wfs` (the token went
   * out of band, e.g. in an email), or `expired`. Always `undefined` with cookie transport.
   */
  token: Readonly<Ref<string | undefined>>;
  /**
   * Starts the workflow, or resumes its run; the same as `restart` once `expired`. The finish of
   * the last run is gone at once. `input` goes out only with a new run, not with a token (see the
   * `input` option).
   */
  start: (input?: Record<string, unknown>) => Promise<void>;
  /**
   * Starts over, as a reload would: the run's token, form and error are dropped,
   * and a start goes out with `input` (default: the `input` option) and the link —
   * the given one, else the one the run started from — unless that link has itself
   * been answered with a `410`; then with no token, a new run. `input` goes out
   * with the new run only, not with the link. With cookie
   * transport a run the cookie still holds is resumed. A call while a restart is
   * under way joins it (its `input` and a changed link are ignored) — unless that
   * one has just found its link dead.
   */
  restart: (input?: Record<string, unknown>) => Promise<void>;
  submit: (data: unknown) => Promise<void>;
  action: (name: string) => Promise<void>;
  actionWithData: (name: string, data: unknown) => Promise<void>;
  /**
   * Whether the current step's form declares the action `name`
   * (`@ui.form.action`, `@wf.action.withData`) — `false` with no form.
   */
  supportsAction: (name: string) => boolean;
  /**
   * Fire an action of the current step the way it is declared: a
   * `@wf.action.withData` one sends `data` with it (`actionWithData`) — the
   * form's data, as `<AsForm>`'s `action` event carries it; without `data`,
   * what `<AsForm>`'s own button sends (the step's `formData`, normalized:
   * `formPayload`). Any other sends its name alone (`action`).
   */
  dispatchAction: (name: string, data?: unknown) => Promise<void>;
  /**
   * Sends the last request again; once `expired`, the same as `restart()`. Its data goes only to the
   * step that failed on it: when the server says that a later step failed (`resendInput: false`),
   * that one runs again without.
   */
  retry: () => Promise<void>;
}

/** `onClick={restart}` hands over the event: that is no input. */
function inputOf(input: Record<string, unknown> | undefined) {
  return typeof input?.preventDefault === "function" ? undefined : input;
}

/** What a session takes from the app around it. */
export interface WfSessionHost {
  /**
   * The app's locale and UI texts: requests say which language they want, and
   * the texts the server serves for it join the app's dict for that locale.
   */
  texts: UiTexts;
  router?: RouterLike;
}

/**
 * One workflow form. `start()` starts the workflow (unless `autoStart` is off),
 * once per session: a single-use token must not be sent twice. The stop aborts
 * the request in flight a microtask later, unless a `start()` comes first; a
 * start after that sends again only while the aborted request has no answer.
 */
export interface WfSession extends Unit {
  wf: UseWfFormReturn;
  /** Aborts the request in flight, at once. */
  abort: () => void;
}

export function createWfSession(options: UseWfFormOptions, host: WfSessionHost): WfSession {
  const tokenName = options.tokenName ?? "wfs";
  const wfidName = options.wfidName ?? "wfid";
  const transport = options.tokenTransport ?? "body";
  const { texts, router } = host;
  const { t } = texts;

  // ── Reactive state (replaced wholesale each round-trip) ────
  const formDef = shallowRef<FormDef | null>(null);
  // Deep reactivity needed: AsForm's field composables mutate nested properties via v-model
  const formData = shallowRef<Record<string, unknown> | null>(null);
  const formContext = shallowRef<Record<string, unknown>>({});
  const errors = shallowRef<Record<string, string>>({});
  const response = shallowRef<unknown>(null);
  const finishedPayload = shallowRef<WfFinished | null>(null);
  const error = shallowRef<unknown>(null);
  const loading = ref(false);
  const finished = ref(false);
  const expired = ref(false);

  /** Increments each time the form schema changes — used as :key on AsForm to force remount. */
  const formKey = ref(0);

  // `persistToken`: the run's token lives in this tab's sessionStorage, never in
  // the URL. Cookie transport stores nothing (the cookie survives a reload); the
  // link is still dropped from the URL once answered.
  const persist = options.persistToken === "session";
  const entry =
    persist && transport !== "cookie"
      ? sessionRunEntry(options.persistTokenKey ?? defaultRunKey())
      : undefined;
  // The link (`initialToken`, or the URL's) is used up once the server has answered
  // a request sent while it was present: `start()` then sends the run's own token,
  // which the server may have rotated.
  let answeredLink: string | undefined;
  let pendingLink: string | undefined;
  /** Answered, but kept in the URL until the run is held elsewhere. */
  let linkToDrop: string | undefined;
  /** The link reported as used: `onLinkUsed` fires once per link. */
  let droppedLink: string | undefined;
  /** The link the current run started from — saved along with its token. */
  let runLink: string | undefined;
  /** What `restart()` goes back to once the link is no longer given (it left the URL). */
  let restartLink: string | undefined;
  /** Tokens answered with a `410`: a link among them is not sent again. */
  const deadTokens = new Set<unknown>();
  /** The token the run died with: none for a new run refused at once. */
  let diedWith: string | undefined;
  /** Changes as a run dies or is started over: a late answer of the old one is dropped. */
  let runId = 0;
  /**
   * Tokens whose last request has no answer (`""`: the cookie's). The server takes
   * a run out of its store as a request arrives and puts it back once the step has
   * run, whether or not the client still waits: a request in between gets a `410`.
   */
  const unanswered = new Set<string>();
  /** The tokens sent again since: the next `410` for one is not final. */
  const unsure = new Set<string>();
  /**
   * The token of a new run whose start failed with no form to show: the step that
   * failed runs again under it, and the server gives it the input of that request.
   * Good for the next request only.
   */
  let failedStart: string | undefined;
  /** Whether the last write of the entry went through (no entry: nothing to hold). */
  let runSaved = true;

  // Seeded with the start token, so a watcher sees only the changes the run makes.
  // Cookie transport holds none: the httpOnly cookie is the token.
  const token = ref(transport === "cookie" ? undefined : startTokenFor(readInitialToken()));
  let lastRequestBody: Record<string, unknown> | undefined;
  /** The link that request falls back to (see `send`). */
  let lastRequestLink: string | undefined;
  let lastPayloadJson: string | undefined;
  /** The language the step on the page was asked for in. */
  let stepLanguage: string | null = null;
  let abortController: AbortController | undefined;

  /** The app's fetch options as they are now, and the headers of a request with its language. */
  function fetchInit(locale: string | undefined): {
    init: RequestInit;
    language: string | null;
    ownLanguage: boolean;
  } {
    const { headers: extraHeaders, ...rest } = options.fetchOptions ?? {};
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(extraHeaders instanceof Headers || Array.isArray(extraHeaders)
        ? Object.fromEntries(extraHeaders)
        : (extraHeaders as Record<string, string> | undefined)),
    };
    // The app's own `Accept-Language` wins over the provided locale.
    const own = new Headers(headers).get("accept-language");
    const ownLanguage = own !== null;
    if (locale && !ownLanguage) headers["Accept-Language"] = locale;
    const init: RequestInit = {
      method: "POST",
      headers,
      ...(transport === "cookie" ? { credentials: "include" as RequestCredentials } : {}),
      ...rest,
    };
    return { init, language: own ?? locale ?? null, ownLanguage };
  }

  function readInitialToken(): string | undefined {
    // Explicit prop wins — lets callers seed from path params / app state.
    if (options.initialToken) return options.initialToken;
    // Also read at setup, where SSR has no window.
    if (transport === "query" && typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get(tokenName) ?? undefined;
    }
    return undefined;
  }

  /**
   * The token a start sends: the saved run's, when there is no link or the same
   * link (it may have been renewed since); else the link until it is answered.
   */
  function startTokenFor(link: string | undefined): string | undefined {
    const run = entry?.load();
    if (run && (!link || run.link === link)) {
      runLink = run.link;
      if (run.pending) unanswered.add(run.token);
      return run.token;
    }
    if (link) runLink = link;
    return unusedLink(link);
  }

  /** The link, while no request sent with it has been answered. */
  function unusedLink(link: string | undefined): string | undefined {
    return link !== answeredLink && !deadTokens.has(link) ? link : undefined;
  }

  /**
   * `wf:<page>:<name>`: two pages running one workflow (an admin page, an
   * invitee's link page; project 1's and project 2's setup) never share a run.
   * The page is the route pattern with its params filled in except the link's
   * (stable when a path-param link leaves the URL), else the pathname.
   */
  function defaultRunKey(): string {
    const route = router?.currentRoute?.value;
    const pattern = route?.matched?.[route.matched.length - 1]?.path;
    const page =
      pattern === undefined
        ? typeof window === "undefined"
          ? ""
          : window.location.pathname
        : fillRoutePattern(pattern, route?.params ?? {}, readInitialToken());
    return `wf:${page}:${options.name}`;
  }

  function setToken(next: unknown): void {
    if (transport === "cookie") return;
    token.value = typeof next === "string" && next ? next : undefined;
    if (entry) runSaved = entry.save(token.value ? savedRun(token.value) : undefined);
  }

  function savedRun(saved: string, link = runLink): SessionRun {
    return { link, token: saved, pending: unanswered.has(saved) || undefined };
  }

  /** What the entry holds, while that is still `sent` (another form of the page may share it). */
  function entryOf(sent: string | undefined): SessionRun | undefined {
    const run = entry?.load();
    return run?.token === sent ? run : undefined;
  }

  /** Notes that the last request with `sent` waits for its answer, or got it. */
  function setUnanswered(sent: string | undefined, waits: boolean): void {
    if (sent === undefined) return;
    if (waits) unanswered.add(sent);
    else unanswered.delete(sent);
    const run = entryOf(sent);
    if (run) entry!.save(savedRun(sent, run.link));
  }

  /**
   * After an answer: the link sent with the request is used up — except a refused
   * request with cookie transport (no cookie was set: the link is still the only
   * copy; a 410 means it is dead anyway). It leaves the URL once the run is held
   * elsewhere: by the cookie, or by a saved entry (a failed save keeps it there).
   */
  function afterAnswer(usedLink: string | undefined, res: Response): void {
    if (usedLink) {
      if (transport === "cookie" && !res.ok && res.status !== 410) {
        pendingLink = usedLink;
      } else {
        answeredLink = usedLink;
        restartLink = undefined;
        linkToDrop = usedLink;
      }
    }
    // Not from a page that is gone: its `onLinkUsed` would take the user back from the next one.
    if (!abortController?.signal.aborted) dropLink();
  }

  function dropLink(): void {
    if (!linkToDrop) return;
    if (transport !== "cookie" && !runSaved) return;
    const link = linkToDrop;
    linkToDrop = undefined;
    linkUsed(link);
  }

  /** The link is no longer needed: take it out of the URL. */
  function linkUsed(link: string): void {
    if (link === droppedLink) return;
    droppedLink = link;
    if (options.onLinkUsed) {
      try {
        options.onLinkUsed();
      } catch (err) {
        // The answer stays good: a throwing handler only leaves the link in the URL.
        if (DEV) console.error("[atscript-ui] useWfForm: onLinkUsed threw:", err);
      }
      return;
    }
    if (!persist || typeof window === "undefined") return;
    if (router) {
      if (DEV) {
        console.warn(
          "[atscript-ui] useWfForm: persistToken: the link token stays in the URL — pass `onLinkUsed` " +
            "(`@link-used` on <AsWfForm>) and remove it with your router.",
        );
      }
      return;
    }
    const url = new URL(window.location.href);
    if (url.searchParams.get(tokenName) !== link) return;
    url.searchParams.delete(tokenName);
    history.replaceState(history.state, "", url);
  }

  /**
   * The body as it goes out. A start with a token resumes a run, and the server
   * would take its `input` (which may come from the address bar) as the answer to
   * the step that waits: it is left out here, and stays in `payload` for a later
   * request without a token, or one that runs a failed start again.
   */
  function buildBody(payload: Record<string, unknown>): Record<string, unknown> {
    const body = { ...payload };
    if (token.value) {
      body[tokenName] = token.value;
    }
    const resumes = wfidName in body && body[tokenName];
    if (resumes && body[tokenName] !== failedStart) delete body.input;
    return body;
  }

  /** A step failed and none waits: an error with the run's token, and no form. */
  function isFailedStep(res: Response, data: unknown): boolean {
    const answer = data as Record<string, unknown> | null;
    // Without the token it may be of a proxy, while the server goes on to a step that waits.
    return !!answer?.[tokenName] && !answer.inputRequired && (!res.ok || !!answer.error);
  }

  function extractToken(data: Record<string, unknown>): void {
    if (tokenName in data) setToken(data[tokenName]);
  }

  /**
   * The run cannot go on: a `410` that hands over no token — or a submit or an
   * action the server found no token with (the cookie went with the run that
   * another tab finished), unless this form has shown the finish itself.
   */
  function isGone(status: number, data: unknown, body: Record<string, unknown>): boolean {
    const answer = data as Record<string, unknown> | null;
    if (answer?.[tokenName]) return false;
    return (
      status === 410 ||
      (status === 400 && answer?.code === "WF_MISSING" && !(wfidName in body) && !finished.value)
    );
  }

  function dropForm(): void {
    formDef.value = null;
    formData.value = null;
    lastPayloadJson = undefined;
  }

  /** The run goes on, or a new one begins. */
  function dropFinish(): void {
    finished.value = false;
    response.value = null;
    finishedPayload.value = null;
  }

  /** The run is over for this client: a finish, or an outlet pause. */
  function endRun(data: Record<string, unknown>, payload: WfFinished | null): void {
    finished.value = true;
    response.value = data;
    finishedPayload.value = payload;
    dropForm();
    // Nothing left to send — unless the answer hands this client a token to
    // resume with (an in-band pause, e.g. `outletHttp({ outlet: "awaiting-payment" })`).
    if (tokenName in data) return;
    setToken(undefined);
    runLink = undefined;
  }

  function processResponse(data: Record<string, unknown>, language: string | null): void {
    if (data.finished) {
      // Cast: `finished: true` discriminator gates this branch.
      endRun(data, data as unknown as WfFinished);
      return;
    }

    // Outlet-pause response (e.g. `outletEmail` from moost-wf): the workflow
    // paused waiting for out-of-band resumption (magic link, webhook, etc.).
    // From the current client's perspective their session is complete —
    // someone else will resume via the token. Treat it as finished so
    // consumers get a clean `@finished` signal instead of falling into the
    // "Unexpected response format" branch and re-submitting. `waiting` is the
    // server's own answer when the outlet delivered no response.
    if (data.sent === true || data.waiting === true || typeof data.outlet === "string") {
      // Outlet pause is conceptually finished-for-this-client but isn't a
      // terminal `WfFinished` envelope — keep finishedPayload null.
      endRun(data, null);
      return;
    }

    if (data.error) {
      error.value = bodyError(data.error, t);
      return;
    }

    const ir = data.inputRequired as
      | { payload: unknown; transport: string; context?: Record<string, unknown> }
      | undefined;

    if (!ir) {
      error.value = { message: t("UI_WF_UNEXPECTED_FORMAT") };
      return;
    }

    const ctx = (ir.context ?? {}) as Record<string, unknown>;
    const { errors: serverErrors, ...remainingCtx } = ctx;

    // Compare serialized payload to detect same-form re-validation.
    // On re-validation the server echoes the same schema with new errors —
    // skip FormDef/FormData rebuild to preserve user-entered values.
    const payloadJson = JSON.stringify(ir.payload);
    if (payloadJson !== lastPayloadJson) {
      lastPayloadJson = payloadJson;
      // Served translated when it carries `$i18n`: the form does not translate it again.
      const type = deserializeServedType(ir.payload as TSerializedAnnotatedType);
      // A new form's values: `@ui.form.fn.value` reads the step's context.
      const step = createAsFormDef(type, remainingCtx);
      // A step sent back with errors keeps its form, with what the user filled in, in another
      // language too. Without errors it may be the next step, which asks for something else.
      const last = formDef.value;
      const refused = Object.keys(serverErrors ?? {}).length > 0;
      const translated =
        refused && language !== stepLanguage && !!last && !!type.id && isSameForm(last, step.def);
      if (!translated) {
        formKey.value++;
        formData.value = step.formData as Record<string, unknown>;
      }
      formDef.value = step.def;
    }
    stepLanguage = language;

    formContext.value = remainingCtx;
    errors.value = (serverErrors as Record<string, string>) ?? {};
    dropFinish();
    error.value = null;
  }

  /** The request in flight (it settles, never rejects). */
  let inFlight: Promise<void> | undefined;

  async function post(body: Record<string, unknown>, link?: string): Promise<void> {
    // Nothing goes out for a dead run.
    if (expired.value) return;
    const request = send(body, link);
    inFlight = request;
    try {
      await request;
    } finally {
      if (inFlight === request) inFlight = undefined;
    }
  }

  /**
   * Cookie transport: a start sends `{ wfid }` with the cookie, and a cookie whose
   * state an in-flight request has just consumed reads as no token — the server
   * would start a second run (aborting the fetch does not stop the server). So a
   * start waits for that request to settle instead of aborting it.
   */
  async function settleInFlight(): Promise<void> {
    const request = inFlight;
    if (!request) return;
    await request;
    // Another request may have begun meanwhile: wait for that one too.
    return settleInFlight();
  }
  const startWaits = (): boolean => transport === "cookie" && inFlight !== undefined;

  /** Sends a request: one for all when another form of the page resumes the same run right now. */
  function ask(
    payload: Record<string, unknown>,
    request: { init: RequestInit; signal: AbortSignal; unsure: boolean },
  ): Promise<WfAnswer> {
    const { init, signal, unsure } = request;
    const doFetch = options.fetch ?? fetch;
    const body = JSON.stringify(payload);
    const send = (until: AbortSignal) =>
      doFetch(options.path, { ...init, signal: until, body }) as Promise<Response>;
    const isToken = payload[tokenName] !== undefined;
    const isResume = wfidName in payload && (isToken || transport === "cookie");
    // Not on a server: its forms are those of many users.
    if (!isResume || typeof window === "undefined") return askServer(send, signal);
    const key = JSON.stringify([options.path, init.headers, init.credentials, body]);
    return askServerOnce(key, isToken, { signal, unsure, send, fetch: doFetch });
  }

  /** `link`: what a start that resumes a saved run falls back to when that run is dead. */
  async function send(body: Record<string, unknown>, link?: string): Promise<void> {
    abortController?.abort();
    abortController = new AbortController();
    const { signal } = abortController;
    const sentIn = runId;
    const payload = buildBody(body);
    failedStart = undefined;
    const sent = payload[tokenName] as string | undefined;
    // The run it spends, if any. With cookie transport the link and the cookie are one.
    const spends = transport === "cookie" ? "" : sent;

    loading.value = true;
    error.value = null;
    lastRequestBody = body;
    lastRequestLink = link;
    // The locale this request is made in: its served texts belong to it, even
    // when the app has switched locale by the time it answers.
    const locale = texts.locale();

    try {
      const { init, language, ownLanguage } = fetchInit(locale);
      const again = spends !== undefined && unanswered.has(spends);
      if (again) unsure.add(spends);
      setUnanswered(spends, true);
      const answer = await ask(payload, { init, signal, unsure: again });
      const { res } = answer;
      const own = spends !== undefined && unsure.delete(spends);
      const wasUnsure = answer.unsure ?? own;
      if (abortController.signal === signal) setUnanswered(spends, false);
      if (sentIn !== runId) return;
      const usedLink = pendingLink;
      pendingLink = undefined;

      let data: unknown;
      try {
        data = await answer.read();
      } catch (err) {
        // Its body broke off: as without an answer, for the token and for the link.
        if (abortController.signal === signal) {
          setUnanswered(spends, true);
          pendingLink = usedLink;
        }
        throw err;
      }
      if (sentIn !== runId) return;
      // Served for the locale this request asked for — not when the app sent its own.
      if (!ownLanguage) texts.merge(locale, servedTexts(data));

      // Always extract token first: a 4xx may carry a fresh wfs handle
      // (HandleStateStrategy single-use handles). Discarding it leaves the
      // form sending a consumed handle on the next submit → permanent 410.
      if (data && typeof data === "object" && !Array.isArray(data)) {
        extractToken(data as Record<string, unknown>);
      }
      // A newer request aborted this one: what shows is that request's. An answer
      // that came through a stop counts: its token is spent.
      const superseded = signal.aborted && (!data || abortController.signal !== signal);
      const refused = isGone(res.status, data, body);
      // The run may be back in a moment: a plain error, and the link stays, too.
      const mayBeBack = refused && wasUnsure && res.status === 410;
      const gone = refused && !mayBeBack && !superseded;
      if (gone) {
        deadTokens.add(sent);
        token.value = undefined;
        if (entryOf(sent)) runSaved = entry!.save(undefined);
        if (link && !entry?.load()) {
          // The link has not been sent yet. Once stopped it waits for the next start.
          if (stopped || signal.aborted) {
            abort();
            return;
          }
          pendingLink = link;
          setToken(link);
          await send(body);
          return;
        }
      }
      // The server may be at work with its token, or have used it: as without an answer.
      const ofNobody = isOfNobody(res, data, tokenName);
      if (ofNobody && abortController.signal === signal) setUnanswered(spends, true);
      if (mayBeBack || ofNobody) pendingLink = usedLink;
      else afterAnswer(usedLink, res);
      if (superseded) return;
      settleAuto();
      // An earlier step has used the input of this request: the one that failed after it must
      // not get it. (With cookie transport the answer has no token, so only this field tells.)
      const inputUsed = (data as { resendInput?: unknown } | null)?.resendInput === false;
      // Its step is done, too: a submit of its form would answer the next one.
      if (inputUsed && payload.input) dropForm();
      if (!(wfidName in payload)) {
        if (inputUsed) lastRequestBody = {};
      } else if (payload.input && !inputUsed && isFailedStep(res, data)) {
        failedStart = token.value;
      }

      if (gone) {
        runId++;
        diedWith = sent;
        expired.value = true;
        dropFinish();
        dropForm();
      }
      if (!res.ok) {
        const errData = data as { error?: string; message?: string; code?: unknown } | null;
        const messageOf = ofNobody ? messageOfNobody : friendlyMessageForStatus;
        const msg = errData?.message || errData?.error || messageOf(res.status, t);
        const failed: WfFormError = { message: msg, status: res.status };
        if (typeof errData?.code === "string") failed.code = errData.code;
        if (data !== null) failed.body = data;
        error.value = failed;
        return;
      }

      if (!data) {
        error.value = { message: t("UI_WF_UNEXPECTED_FORMAT") };
        return;
      }

      processResponse(data as Record<string, unknown>, language);
    } catch (err) {
      // A newer request took over, or the form has gone. An abort that is not ours is a failure as any
      // other: the `fetch` of the app may give up after some time.
      if (sentIn !== runId || signal.aborted) return;
      settleAuto();
      let message = (err instanceof Error && err.message) || t("UI_WF_NETWORK_ERROR");
      // The words of the browser are for developers: "Failed to fetch".
      if (isWithoutAnswer(err)) message = t("UI_OFFLINE_NOT_SENT");
      error.value = { message };
    } finally {
      // A request a newer one aborted leaves `loading` to that one.
      if (abortController.signal === signal) loading.value = false;
    }
  }

  async function start(given?: Record<string, unknown>): Promise<void> {
    const input = inputOf(given);
    dropFinish();
    if (startWaits()) await settleInFlight();
    await (expired.value ? restart(input) : begin(input));
  }

  async function begin(input: Record<string, unknown> | undefined): Promise<void> {
    const link = readInitialToken() ?? restartLink;
    // The saved run's token, or the link until it is answered (a changed value
    // is a new link). Otherwise the run's own token goes: none once it is over.
    const startToken = startTokenFor(link);
    // With `persistToken` this saves it before the first request.
    if (startToken) setToken(startToken);
    pendingLink = unusedLink(link);

    // Dev-only: surface the silent magic-link footgun (URL has ?wfs=… but
    // initialToken was not wired, so the flow restarts instead of resuming).
    if (DEV && !link && transport !== "query") {
      const urlToken = new URLSearchParams(window.location.search).get(tokenName);
      if (urlToken) {
        console.warn(
          `[atscript-ui] useWfForm: URL contains ?${tokenName}=… but no \`initialToken\` ` +
            `was passed and \`tokenTransport\` is "${transport}". ` +
            `Workflow will start fresh instead of resuming the magic-link flow. ` +
            `Pass the token as \`initialToken\` or set \`tokenTransport: "query"\`.`,
        );
      }
    }

    const body: Record<string, unknown> = { [wfidName]: options.name };
    if (input) body.input = { formData: input };
    // `buildBody` adds the token; with cookie transport the start token rides
    // the body (the cookie carries the run after the first answer).
    if (startToken && transport === "cookie") body[tokenName] = startToken;

    // A saved run was resumed: the link itself is still to be tried.
    await post(body, startToken && startToken !== link ? pendingLink : undefined);
  }

  /** The restart under way: a second one would spend a single-use link twice. */
  let restarting: Promise<void> | undefined;
  function restart(input?: Record<string, unknown>): Promise<void> {
    // A handler of the 410 calls while the restart that got it settles. After a dead
    // link a new run is still to be tried; after a refused new run there is nothing
    // else, and an app that always restarts would send without end.
    if (restarting && !(expired.value && diedWith)) return restarting;
    const own = startOver(inputOf(input) ?? options.input).finally(() => {
      if (restarting === own) restarting = undefined;
    });
    restarting = own;
    return own;
  }

  async function startOver(input: Record<string, unknown> | undefined): Promise<void> {
    runId++;
    restartLink = readInitialToken() ?? runLink;
    answeredLink = undefined;
    setToken(undefined);
    dropForm();
    expired.value = false;
    dropFinish();
    error.value = null;
    // A stop before the answer: the next start sends it again.
    restartInput = input;
    if (auto === "settled") auto = "sent";
    if (startWaits()) await settleInFlight();
    await begin(input);
  }

  async function submit(data: unknown): Promise<void> {
    await post({ input: { formData: data } });
  }

  async function action(name: string): Promise<void> {
    await post({ input: { action: name } });
  }

  async function actionWithData(name: string, data: unknown): Promise<void> {
    await post({ input: { action: name, formData: data } });
  }

  // The current step's declared actions gate a fired one and route it (`getDeclaredFormAction`).
  function supportsAction(name: string): boolean {
    return !!formDef.value && getDeclaredFormAction(formDef.value, name) !== undefined;
  }

  function dispatchAction(name: string, data?: unknown): Promise<void> {
    const def = formDef.value;
    if (!def || !getDeclaredFormAction(def, name)?.withData) return action(name);
    return actionWithData(name, data === undefined ? stepPayload(def) : data);
  }

  /** What the step's form sends with an action, as `<AsForm>`'s button does: its data, normalized. */
  function stepPayload(def: FormDef): unknown {
    const value = (toRaw(formData.value) as { value?: unknown } | null)?.value;
    return formPayload(def, getFormValidator(def).normalize(value));
  }

  async function retry(): Promise<void> {
    if (lastRequestBody && wfidName in lastRequestBody && startWaits()) await settleInFlight();
    // Also the second of two calls: the restart of the first is on its way, with no outcome yet.
    if (expired.value || (restarting && !error.value)) await restart();
    else if (lastRequestBody) await post(lastRequestBody, unusedLink(lastRequestLink));
  }

  const abort = () => abortController?.abort();

  // ── The automatic start ────────────────────────────────────
  let stopped = false;
  let autoWaits = false;
  let auto: "due" | "sent" | "settled" = "due";
  let restartInput: Record<string, unknown> | undefined;

  /** The automatic request, or one sent after it, has an outcome to show. */
  function settleAuto(): void {
    if (auto === "sent") auto = "settled";
  }

  async function autoStart(): Promise<void> {
    if (autoWaits) return;
    // Waits here, not in `start()`: what it waits for may make it needless.
    autoWaits = true;
    while (startWaits()) await settleInFlight();
    autoWaits = false;
    if (stopped || !(auto === "due" || (auto === "sent" && abortController?.signal.aborted))) {
      return;
    }
    auto = "sent";
    await start(restartInput ?? options.input);
  }

  return {
    wf: {
      formDef,
      formData,
      formContext,
      errors,
      formKey,
      loading,
      finished,
      response,
      finishedPayload,
      error,
      expired,
      token,
      start,
      restart,
      submit,
      action,
      actionWithData,
      supportsAction,
      dispatchAction,
      retry,
    },
    abort,
    start() {
      stopped = false;
      dropLink();
      if (options.autoStart !== false) void autoStart();
      return () => {
        stopped = true;
        queueMicrotask(() => {
          if (stopped) abort();
        });
      };
    },
  };
}
