'use client';

import Link from 'next/link';
import { ArrowRightIcon } from 'lucide-react';
import { errorMessage, SavedNotice } from '@outcometrik/access';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
  PageHeader,
} from '@outcometrik/ui';
import { AcademicQuery } from '../academic-query';
import type { CatalogResource } from './api';
import { CatalogResourceTable } from './catalog-resource-table';
import {
  CATALOG_RESOURCES,
  isCatalogResource,
  type CatalogData,
} from './catalog-schema';
import { CatalogWorkspace } from './catalog-workspace';
import { useAcademicCatalog } from './use-academic-catalog';

/**
 * Institution administrator academic catalog management workspace.
 */
export function AcademicCatalogDashboard({
  initialResource,
  resourcePage,
}: {
  initialResource?: CatalogResource;
  resourcePage?: string;
}) {
  const {
    session,
    selectedInstitution,
    isAdministrator,
    notice,
    setNotice,
    catalog,
  } = useAcademicCatalog();
  const validResourcePage =
    resourcePage && isCatalogResource(resourcePage) ? resourcePage : undefined;
  const pageDefinition = CATALOG_RESOURCES.find(
    (item) => item.id === validResourcePage,
  );

  if (session.isPending) {
    return (
      <section className="flex w-full flex-col gap-4" role="status">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-72 w-full" />
      </section>
    );
  }
  if (session.isError) {
    return (
      <section className="mx-auto w-full max-w-3xl">
        <Alert variant="destructive" role="alert">
          <AlertTitle>Unable to verify access</AlertTitle>
          <AlertDescription>{errorMessage(session.error)}</AlertDescription>
        </Alert>
      </section>
    );
  }
  if (!session.data?.user) {
    return (
      <section className="mx-auto w-full max-w-3xl">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Sign in to manage academic structure</EmptyTitle>
            <EmptyDescription>
              <a href="/login">
                Go to sign in
                <ArrowRightIcon
                  className="ml-1 inline size-3.5"
                  aria-hidden="true"
                />
              </a>
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </section>
    );
  }
  if (!isAdministrator || !selectedInstitution) {
    return (
      <section className="mx-auto w-full max-w-3xl">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Institution administrator access required</EmptyTitle>
            <EmptyDescription>
              This setup workspace is limited to institution administrators.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </section>
    );
  }
  if (resourcePage && !validResourcePage) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Catalog entity not found</EmptyTitle>
            <EmptyDescription>
              <Link href="/admin/academic">Return to the academic catalog</Link>
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </main>
    );
  }

  return (
    <section className="flex w-full flex-col gap-4">
      {pageDefinition && (
        <Link href="/admin/academic" className="self-start text-sm underline">
          Back to academic catalog
        </Link>
      )}
      <PageHeader
        title={
          pageDefinition
            ? `${pageDefinition.label} records`
            : 'Academic catalog'
        }
        description={
          pageDefinition &&
          `Manage the institution’s ${pageDefinition.label.toLowerCase()} records.`
        }
      />
      <SavedNotice message={notice} />
      <AcademicQuery query={catalog}>
        <AcademicQuery.Loading>
          <div className="space-y-4" role="status">
            <span className="sr-only">Loading academic records…</span>
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        </AcademicQuery.Loading>
        <AcademicQuery.Error>
          {(error) => (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Unable to load academic records</AlertTitle>
              <AlertDescription>
                {errorMessage(error)}
                <Button
                  variant="outline"
                  className="mt-3"
                  onClick={() => void catalog.refetch()}
                >
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </AcademicQuery.Error>
        <AcademicQuery.Ready<CatalogData>>
          {(data) =>
            validResourcePage ? (
              <CatalogResourceTable
                resource={validResourcePage}
                data={data}
                institutionId={selectedInstitution.id}
                onSaved={(resource) =>
                  setNotice(
                    `${CATALOG_RESOURCES.find((item) => item.id === resource)?.label} saved. Related records refreshed.`,
                  )
                }
              />
            ) : (
              <CatalogWorkspace
                data={data}
                institutionId={selectedInstitution.id}
                initialResource={initialResource}
                onSaved={(resource) =>
                  setNotice(
                    `${CATALOG_RESOURCES.find((item) => item.id === resource)?.label} saved. Related records refreshed.`,
                  )
                }
              />
            )
          }
        </AcademicQuery.Ready>
      </AcademicQuery>
      <p className="text-sm text-muted-foreground">
        Student and instructor accounts are created in People & access. Each
        person’s account ID is listed there; use it when adding memberships,
        assignments, or enrollments here.
      </p>
    </section>
  );
}
