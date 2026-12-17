'use client';

import { errorMessage, SessionMenu } from '@outcometrik/access';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Field,
  FieldLabel,
  NativeSelect,
  NativeSelectOption,
  Separator,
  Skeleton,
} from '@outcometrik/ui';
import { AcademicQuery } from '../academic-query';
import type { CatalogResource } from './api';
import { CatalogProgressCard } from './catalog-progress-card';
import { CatalogRecordForm } from './catalog-record-form';
import { CATALOG_RESOURCES, type CatalogData } from './catalog-schema';
import { useAcademicCatalog } from './use-academic-catalog';

/**
 * Institution administrator academic catalog management workspace.
 */
export function AcademicCatalogDashboard() {
  const {
    session,
    institutions,
    selectedInstitution,
    setInstitutionId,
    isAdministrator,
    resource,
    setResource,
    notice,
    setNotice,
    catalog,
  } = useAcademicCatalog();

  if (session.isPending) {
    return (
      <main className="mx-auto max-w-5xl space-y-4 p-8" role="status">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-72 w-full" />
      </main>
    );
  }
  if (session.isError) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <Alert variant="destructive" role="alert">
          <AlertTitle>Unable to verify access</AlertTitle>
          <AlertDescription>{errorMessage(session.error)}</AlertDescription>
        </Alert>
      </main>
    );
  }
  if (!session.data?.user) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Sign in to manage academic structure</EmptyTitle>
            <EmptyDescription>
              <a href="/login">Go to sign in →</a>
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </main>
    );
  }
  if (!isAdministrator || !selectedInstitution) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Institution administrator access required</EmptyTitle>
            <EmptyDescription>
              This setup workspace is limited to institution administrators.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-6xl flex-col gap-6 p-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Institution setup</p>
          <h1 className="text-3xl font-semibold">Academic structure</h1>
        </div>
        <SessionMenu />
      </header>
      <Button asChild variant="outline" className="self-start">
        <a href="/admin">Back to institution dashboard</a>
      </Button>
      {institutions.length > 1 && (
        <Field>
          <FieldLabel htmlFor="catalog-institution">Institution</FieldLabel>
          <NativeSelect
            id="catalog-institution"
            value={selectedInstitution.id}
            onChange={(event) => setInstitutionId(event.target.value)}
          >
            {institutions.map((institution) => (
              <NativeSelectOption key={institution.id} value={institution.id}>
                {institution.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {notice && (
        <Alert role="status">
          <AlertTitle>Record created</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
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
          {(data) => (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]">
              <Card>
                <CardHeader>
                  <CardTitle>Create academic record</CardTitle>
                  <CardDescription>
                    Build the catalog in order. A program course must be
                    approved before you can create its offering.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Field>
                    <FieldLabel htmlFor="catalog-resource">
                      Record type
                    </FieldLabel>
                    <NativeSelect
                      id="catalog-resource"
                      value={resource}
                      onChange={(event) =>
                        setResource(event.target.value as CatalogResource)
                      }
                    >
                      {CATALOG_RESOURCES.map((item) => (
                        <NativeSelectOption key={item.id} value={item.id}>
                          {item.label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Separator />
                  <CatalogRecordForm
                    key={`${selectedInstitution.id}-${resource}`}
                    resource={resource}
                    institutionId={selectedInstitution.id}
                    data={data}
                    onSaved={() =>
                      setNotice(
                        `${CATALOG_RESOURCES.find((item) => item.id === resource)?.label} saved. Related records refreshed.`,
                      )
                    }
                  />
                </CardContent>
              </Card>
              <CatalogProgressCard data={data} />
            </div>
          )}
        </AcademicQuery.Ready>
      </AcademicQuery>
      <p className="text-sm text-muted-foreground">
        Student and instructor accounts are created in People & access. Copy the
        account ID from the creation response when adding memberships,
        assignments, or enrollments here.
      </p>
    </main>
  );
}
