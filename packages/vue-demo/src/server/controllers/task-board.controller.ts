import { AsDbReadableController, DbActionsFrom, ViewController } from "@atscript/moost-db";
import type { TDbComputeHostContext } from "@atscript/moost-db";
import { Authenticate } from "@moostjs/event-http";
import { taskBoardView } from "../db";
import type { TaskBoardView } from "../schemas/task-board.as";
import { SessionGuard } from "../auth/session.guard";
import { useSession } from "../auth/use-session";
import { TasksController } from "./tasks.controller";

/**
 * View-delegated actions showcase. The `task_board` view lists tasks joined
 * with their assignee and exposes the task id as `taskId`; `@DbActionsFrom`
 * lists `TasksController`'s row actions on the board rows with the derived
 * `idMap: { id: "taskId" }`. The actions stay the source's — its route,
 * ARBAC grants and `disabled` decide; "all matching" runs on the view's
 * `POST delegated-actions/:name`.
 *
 * Mounted under `db/tables/` because the demo client resolves every table
 * page as `/api/db/tables/<apiPath>`. Session-authenticated only (no ARBAC
 * on the view itself): the delegated actions are authorized by
 * `TasksController`'s ARBAC, which `@DbActionsFrom` evaluates as the source
 * — a viewer sees the board, but none of the task actions.
 *
 * `progress` is a host-computed field (`@db.compute.host`): the database has
 * no column for it; `computeHost` fills it on every read that serves it.
 */
@Authenticate(SessionGuard)
@ViewController(taskBoardView, "db/tables/task-board")
@DbActionsFrom(() => TasksController)
export class TaskBoardController extends AsDbReadableController<typeof TaskBoardView> {
  /**
   * For a browser that keeps rows (`client/api/offline.ts`): whose they are. The controllers with
   * ARBAC say it by themselves, with the id of `DemoArbacUserProvider`.
   */
  protected override offlineOwner() {
    const session = useSession();
    return session ? String(session.userId) : undefined;
  }

  protected computeHost(rows: Partial<TaskBoardView>[], ctx: TDbComputeHostContext<TaskBoardView>) {
    if (!ctx.fields.has("progress")) return;
    for (const row of rows) {
      const estimate = row.estimate ?? 0;
      row.progress = estimate > 0 ? `${Math.round(((row.spent ?? 0) / estimate) * 100)}%` : "—";
    }
  }
}
