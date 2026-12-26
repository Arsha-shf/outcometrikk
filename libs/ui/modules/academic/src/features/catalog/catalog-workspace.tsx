'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@outcometrik/ui';
import type { CatalogResource } from './api';
import { CatalogResourceGallery } from './catalog-resource-gallery';
import { CatalogResourceTable } from './catalog-resource-table';
import type { CatalogData } from './catalog-schema';

export function CatalogWorkspace({
  data,
  institutionId,
  initialResource,
  onSaved,
}: {
  data: CatalogData;
  institutionId: string;
  initialResource?: CatalogResource;
  onSaved: (resource: CatalogResource) => void;
}) {
  const table = (resource: CatalogResource) => (
    <CatalogResourceTable
      data={data}
      institutionId={institutionId}
      onSaved={onSaved}
      resource={resource}
    />
  );

  return (
    <Tabs defaultValue={initialResource ? 'all' : 'programs'}>
      <TabsList>
        <TabsTrigger value="programs">Programs & terms</TabsTrigger>
        <TabsTrigger value="courses">Course catalog</TabsTrigger>
        <TabsTrigger value="offerings">Course offerings</TabsTrigger>
        <TabsTrigger value="all">All records</TabsTrigger>
      </TabsList>
      <TabsContent value="programs" className="flex flex-col gap-6">
        <section
          className="flex flex-col gap-2"
          aria-labelledby="catalog-programs-heading"
        >
          <h2 id="catalog-programs-heading" className="text-sm font-medium">
            Programs
          </h2>
          {table('programs')}
        </section>
        <section
          className="flex flex-col gap-2"
          aria-labelledby="catalog-terms-heading"
        >
          <h2 id="catalog-terms-heading" className="text-sm font-medium">
            Academic terms
          </h2>
          {table('terms')}
        </section>
      </TabsContent>
      <TabsContent value="courses">{table('courses')}</TabsContent>
      <TabsContent value="offerings">{table('offerings')}</TabsContent>
      <TabsContent value="all">
        <CatalogResourceGallery
          data={data}
          institutionId={institutionId}
          initialResource={initialResource}
          onSaved={onSaved}
        />
      </TabsContent>
    </Tabs>
  );
}
