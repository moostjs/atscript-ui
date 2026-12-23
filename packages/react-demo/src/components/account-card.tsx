import type { ReactNode } from "react";

/** The card of the pages before one has signed in. */
export function AccountCard({
  title,
  className = "min-w-[360px]",
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex flex-col gap-$s p-$l layer-0 border-1 rounded-r2 shadow-popup ${className}`}
    >
      <div className="flex items-center gap-$m mb-$s">
        <img src="/logo.svg" alt="AtShop" className="size-22" />
        <div className="flex flex-col">
          <h1 className="text-lg font-700 m-0">{title}</h1>
          <p className="scope-grey font-mono text-callout font-600 tracking-[0.14em] uppercase text-current/60 m-0">
            atscript-ui demo
          </p>
        </div>
      </div>
      {children}
    </div>
  );
}
