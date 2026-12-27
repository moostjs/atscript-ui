---
description: Processes of several forms that your server leads, such as a checkout or an approval - what a workflow is, how page and server talk, and which page answers what.
---

# Workflows

A workflow is a process of several forms, such as a checkout or an approval. The server decides which form comes
next, checks every answer and keeps the state. The page shows one component, `<AsWfForm>`, from the first form to
the end.

Use it when the next step depends on what only the server knows or may decide. For one form that saves one record,
a plain [form](/forms/) is enough.

## An example

The steps, on the server, as methods of a class with the decorators of [Moost](https://moost.org/wf/):

```ts fragment
@Workflow("checkout")
@WorkflowSchema<CheckoutContext>([
  "load-cart",
  "address",
  { id: "payment", condition: (ctx) => Number(ctx.total) > 0 },
  "place",
])
checkout() {}

@Step("address")
address(@WfInput() input: AddressForm, @WorkflowParam("context") ctx: CheckoutContext) {
  ctx.address = input; // runs with a valid address only
}
```

The page:

::: vue

```vue
<AsWfForm path="/api/wf" name="orders/checkout" :types="types" />
```

:::

::: react

```tsx fragment
<AsWfForm path="/api/wf" name="orders/checkout" types={types} />
```

:::

::: picture
![Three steps side by side. The form "Where should it go?" with an address, the form "How will you pay?" with the choice of an invoice, and the message "Thank you! Your order has the number 1133."](/pictures/workflow-steps.webp)

What the user sees, all in one `<AsWfForm>`.

1. **The first form** comes with the answer to the start.
2. **The next one** takes its place when the address is right.
3. **The end** is a [message](/workflows/finish-screens).

:::

## How it works

```
page                              server
  │  start "orders/checkout"        │
  ├────────────────────────────────►│
  │      the address form, a token  │  runs until a step asks
  │◄────────────────────────────────┤
  │  the address, the token         │
  ├────────────────────────────────►│
  │              the payment form   │  checks it, goes on
  │◄────────────────────────────────┤
  │  …                              │
  │  the end: a message, a redirect │
  │◄────────────────────────────────┤
```

- Each form is an `.as` type. The server sends it with the answer, so the page needs no code for a new step.
- One user going through the workflow is a **run**. The [**token**](https://wooks.moost.org/wf/tokens#what-a-token-is) stands for the waiting run. Whoever has it can go on
  with the run.
- The [**context**](https://moost.org/wf/steps#read-the-context-and-the-input) is the data of the run. It stays on the server, or travels encrypted, and the page sees only
  [what a form asks for](/workflows/context).

The server part runs on [Moost](https://moost.org/wf/), with `@atscript/moost-wf`. The page uses
`@atscript/vue-wf` or `@atscript/react-wf`.

## Where to go

| I want to                                  | Page                                                                                               |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Build one, step by step                    | [Quick Start](/workflows/hello-world)                                                              |
| Write steps, branches and the endpoint     | [Write the Workflow](/workflows/server-authoring)                                                  |
| Check an answer and send the form back     | [Form Input & Errors](/workflows/form-input)                                                       |
| Add buttons such as "Back" or "Save"       | [Actions](/workflows/actions)                                                                      |
| Show data of the run in a form             | [Pass Context to the Form](/workflows/context)                                                     |
| Choose how a waiting run is kept           | [Choose Where the State Lives](/workflows/state-persistence), [in your database](/workflows/store) |
| Go on through a link in an email           | [Pause for an Email](/workflows/outlets-resume)                                                    |
| Survive a reload                           | [Links and Reloads](/workflows/reloads), [Keep the Token Yourself](/workflows/own-token-storage)   |
| Set up the page, its errors and requests   | [The Workflow on the Page](/workflows/client)                                                      |
| Know what a start, a retry and a `410` do  | [Starts, Retries and Expired Runs](/workflows/start-and-expire)                                    |
| End with a message, a redirect or a choice | [Finish Screens](/workflows/finish-screens)                                                        |
| Use markup of my own                       | [Your Own Workflow UI](/workflows/own-ui)                                                          |
| See all of it in one place                 | [A Checkout from Start to End](/workflows/recipes)                                                 |

Sign-in, sign-up, codes and invitations are ready-made [workflows of Aooth](https://aooth.moost.org/moost/workflows),
which use the same component.
