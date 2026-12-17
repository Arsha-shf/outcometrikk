'use client';

import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@outcometrik/ui';
import {
  CATALOG_RESOURCES,
  recordLabel,
  type CatalogData,
} from './catalog-schema';

/** Displays summary counts and existing records for core institutional catalog scopes. */
export function CatalogProgressCard({ data }: { data: CatalogData }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Setup progress</CardTitle>
        <CardDescription>
          Records visible in this institution’s authorized scopes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {CATALOG_RESOURCES.slice(0, 6).map((item) => (
          <section key={item.id} aria-labelledby={`catalog-list-${item.id}`}>
            <div className="flex items-center justify-between gap-3">
              <h3
                id={`catalog-list-${item.id}`}
                className="text-sm font-medium"
              >
                {item.label}
              </h3>
              <Badge variant="outline">{data[item.id].length}</Badge>
            </div>
            {data[item.id].length > 0 ? (
              <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto text-sm text-muted-foreground">
                {data[item.id].map((row) => (
                  <li key={row.id} className="truncate">
                    {recordLabel(item.id, row, data)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                No records yet.
              </p>
            )}
          </section>
        ))}
      </CardContent>
    </Card>
  );
}
