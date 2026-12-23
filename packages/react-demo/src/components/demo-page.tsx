import type { ReactNode } from "react";
import { useAsFormState, type AsFormHandle } from "@atscript/react-form";
import { DarkToggle } from "./dark-toggle";

/** The frame of every page: its title, what it shows, and the way back. */
export function DemoPage({
  title,
  lead,
  aside,
  width = "max-w-2xl",
  gap = "gap-$l",
  back = ["/forms-demo", "← back to forms hub"],
  children,
}: {
  title: string;
  lead: ReactNode;
  /** Next to the title. */
  aside?: ReactNode;
  width?: string;
  gap?: string;
  back?: [href: string, text: string];
  children: ReactNode;
}) {
  const heading = (
    <>
      <h1 className="text-h3 m-0">{title}</h1>
      <p className="text-callout text-current-muted m-0 mt-$xxs">{lead}</p>
    </>
  );
  return (
    <div className="min-h-screen layer-1">
      <div className={`${width} mx-auto p-$l flex flex-col ${gap}`}>
        <header className="flex flex-col gap-$xs">
          <div className="flex items-center justify-between gap-$s">
            <p className="font-mono text-callout font-600 tracking-[0.14em] uppercase text-current/60 m-0">
              atscript-ui · forms demo
            </p>
            <DarkToggle />
          </div>
          {aside ? (
            <div className="flex items-start gap-$m">
              <div className="flex-1">{heading}</div>
              {aside}
            </div>
          ) : (
            heading
          )}
          <a href={back[0]} className="text-callout text-current/60 underline mt-$xs self-start">
            {back[1]}
          </a>
        </header>
        {children}
      </div>
    </div>
  );
}

/** The data of a form as JSON, as the user edits it. */
export function FormPreview({
  form,
  testId,
  title = "Form data preview",
  className = "mt-$l ",
}: {
  form: AsFormHandle<any, any>;
  testId?: string;
  title?: string;
  className?: string;
}) {
  return (
    <details className={`${className}layer-0 border-1 rounded-r2 p-$m text-callout`}>
      <summary className="cursor-pointer font-600 text-current-muted">{title}</summary>
      <pre data-testid={testId} className="mt-$s overflow-auto text-callout">
        <FormData form={form} />
      </pre>
    </details>
  );
}

/** `value`: the data itself, without the container the form keeps it in. */
export function FormData({ form, value }: { form: AsFormHandle<any, any>; value?: boolean }) {
  const data = useAsFormState((state) => state.data, form);
  return JSON.stringify(value ? data : { value: data }, null, 2);
}
