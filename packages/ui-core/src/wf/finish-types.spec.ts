import type * as server from "@atscript/moost-wf";
import { expectTypeOf, it } from "vitest";
import type * as client from "./finish-types";

// Checked by the typecheck task, not at run time.
it("the finish types are those of the server", () => {
  expectTypeOf<client.WfFinished<string>>().toEqualTypeOf<server.WfFinished<string>>();
  expectTypeOf<client.WfMessage>().toEqualTypeOf<server.WfMessage>();
  expectTypeOf<client.WfNext>().toEqualTypeOf<server.WfNext>();
  expectTypeOf<client.WfButton>().toEqualTypeOf<server.WfButton>();
  expectTypeOf<client.WfActionRequest>().toEqualTypeOf<server.WfActionRequest>();
});
