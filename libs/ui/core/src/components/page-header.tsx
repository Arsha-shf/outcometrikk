import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: ReactNode;
  titleId?: string;
  description?: ReactNode;
  actions?: ReactNode;
}

/** The one page heading used by every role workspace. */
export function PageHeader({
  title,
  titleId,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-border pb-4">
      <div className="min-w-0 space-y-1">
        <h1
          id={titleId}
          className="text-page-title text-balance text-foreground"
        >
          {title}
        </h1>
        {description ? (
          <p className="max-w-[70ch] text-sm text-pretty text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}
