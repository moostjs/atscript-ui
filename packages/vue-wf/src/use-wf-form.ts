import { useAsTexts } from "@atscript/vue-form/locale";
import {
  createWfSession,
  type RouterLike,
  type UseWfFormOptions,
  type UseWfFormReturn,
} from "@atscript/ui-core/wf";
import { getCurrentInstance, onMounted, onUnmounted } from "vue";

export type { UseWfFormOptions, UseWfFormReturn, WfFormError } from "@atscript/ui-core/wf";

export function useWfForm(options: UseWfFormOptions): UseWfFormReturn {
  const session = createWfSession(options, {
    texts: useAsTexts(),
    router: getCurrentInstance()?.appContext.config.globalProperties.$router as
      | RouterLike
      | undefined,
  });
  onMounted(() => {
    session.start();
  });
  // Not only the stop of a start: the host may have sent a request before the mount.
  onUnmounted(session.abort);
  return session.wf;
}
