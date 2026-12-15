import type { ReactNode } from 'react';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@outcometrik/ui';

/** Full-width notice used when a workspace cannot be shown (auth, access, errors). */
export function Gate({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-lg items-center py-12">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>{title}</h1>
          </EmptyTitle>
          <EmptyDescription>
            <div>{children}</div>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
