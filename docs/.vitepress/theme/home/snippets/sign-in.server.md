```ts:no-line-numbers excerpt
@Controller()
export class SignInFlow {
  // #region
  @Workflow("auth/sign-in")
  @WorkflowSchema<SignIn>([
    { id: "password" },
    { id: "code", condition: (ctx) => ctx.usesCodes },
    { id: "welcome" },
  ])
  // #endregion
  flow() {}
}
```
