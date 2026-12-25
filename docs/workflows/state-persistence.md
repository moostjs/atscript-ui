---
description: Keep a waiting run on your server or encrypted in its token - what each way protects, which one is safe for payments and codes, and how to end a run.
---

# Choose Where the State Lives

While a run waits for an answer, its state has to be somewhere. There are two ways, called [strategies](https://moost.org/wf/state): on your server,
or encrypted in the token that the browser holds.

|                          | `HandleStateStrategy`               | `EncapsulatedStateStrategy`                   |
| ------------------------ | ----------------------------------- | --------------------------------------------- |
| The state is             | in a store of yours                 | in the token, encrypted                       |
| Needs                    | a table, or Redis                   | a secret of 32 bytes                          |
| A used token             | is dead, or stands at the next step | works again, until it expires                 |
| A counter in the context | counts                              | protects nothing                              |
| You can end a run        | yes                                 | no                                            |
| Good for                 | everything that has an effect       | forms of several pages that only collect data |

::: danger The encrypted token is not for sign-in, codes, passwords or payments
The server keeps nothing, so a client can send an older token again, also after the end of the run. The steps after it
then run again: the order is placed twice, and each wrong code is the first wrong code. When in doubt, store the state.
:::

## Store the state

```ts
// src/server/wf-state.ts
import { HandleStateStrategy } from "@moostjs/event-wf";
import { wfStore } from "./wf-store";

export const wfState = new HandleStateStrategy({
  store: wfStore,
  defaultTtl: 60 * 60_000, // a form can wait for an hour
  hashHandles: true,
});
```

- **`store`**: [`AsWfStore`](/workflows/store) keeps the runs in a table of your database. `WfStateStoreMemory` of
  `@moostjs/event-wf` is for development: it is empty after a restart, and a second process does not see it. For Redis,
  [write a store](https://moost.org/wf/state#write-a-store).
- **`defaultTtl`**, in milliseconds, counts [from each pause](https://moost.org/wf/state#how-long-a-run-can-wait). **Without it a state never expires.** A step can set its own
  with `@StepTTL(ms)`.
- **`hashHandles`** is off by default. Turn it on, see below.

## Keep it in the token

```ts
import { EncapsulatedStateStrategy } from "@moostjs/event-wf";

export const sealedState = new EncapsulatedStateStrategy({
  secret: process.env.WF_SECRET!, // openssl rand -hex 32
  defaultTtl: 30 * 60_000,
});
```

The client can neither read nor change it. The token is new after each answer and grows with the context, so keep the
context small. If the secret changes, all open runs are lost.

## One for each workflow

Give each strategy a name, and choose when a run starts:

```ts fragment
handleAsOutletRequest(
  {
    allow: ["orders/checkout", "orders/feedback"],
    state: {
      strategies: { stored: wfState, sealed: sealedState },
      default: (_wfid, flowId) =>
        normalizeWfId(flowId) === "orders/feedback" ? "sealed" : "stored",
    },
    outlets: [createAsHttpOutlet()],
    // beforeResume as before
  },
  this.wf,
);
```

::: warning Decide by the second argument
The first one is the text that the client has sent. `orders/checkout` and `/orders/checkout` start the same workflow, so
a comparison with that text lets a client choose the weaker strategy. `flowId` is the workflow that really runs, and
`normalizeWfId()` removes its leading slash. Let the stored one be the answer for everything you do not name.
:::

The name is the first part of the token (`stored.4f1c…`), so a resumed run finds its strategy by itself. It may have
letters, digits, `_` and `-`. A step can change the strategy for the next pause with
[`swapStrategy()`](https://moost.org/wf/outlets-api#swapstrategy-name).

## Handles hashed at rest {#handles-hashed-at-rest}

A token is a key: whoever holds the link of an approval can approve. Without `hashHandles`, the store has these keys as
they are, and a backup of the database is a list of working links. With `hashHandles: true` it has only a hash of each.

- Turning it on later is safe: runs that already wait go on.
- With `hashHandles: { secret }` the hash needs a secret, too. That is for a `generateHandle` of your own whose handles
  could be guessed. A new secret ends all open runs.

More, also about a `generateHandle` of your own, is in
[Hash the tokens in the store](https://moost.org/wf/state#hash-the-tokens-in-the-store).

## End a run from the server

Give the part of the token after the first dot to the strategy that made it:

```ts fragment
await wfState.consume(token.slice(token.indexOf(".") + 1));
```

The next request with this token answers `410`, and the page shows that the run
[has expired](/workflows/start-and-expire#expired-runs). An encrypted token cannot be ended.

## Next steps

- [Store Runs in Your Database](/workflows/store): the table, and how to clean it up.
- [Links and Reloads](/workflows/reloads): how the page keeps the token.
- [Token rules](https://wooks.moost.org/wf/tokens): what happens to a token in every case.
