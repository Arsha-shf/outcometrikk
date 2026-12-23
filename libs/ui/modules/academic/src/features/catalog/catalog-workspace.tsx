'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@outcometrik/ui';
import type { CatalogResource } from './api';
import { CatalogResourceGallery } from './catalog-resource-gallery';
import { CatalogResourceTable } from './catalog-resource-table';
import type { CatalogData } from './catalog-schema';

export function CatalogWorkspace(props: {
  data: CatalogData;
  institutionId: string;
  initialResource?: CatalogResource;
  onSaved: (resource: CatalogResource) => void;
}) {
  const table = (resource: CatalogResource) => (
    <CatalogResourceTable {...props} resource={resource} />
  );

  return (
    <Tabs defaultValue={props.initialResource ? 'all' : 'programs'}>
      <TabsList>
        <TabsTrigger value="programs">Programs & terms</TabsTrigger>
        <TabsTrigger value="courses">Course catalog</TabsTrigger>
        <TabsTrigger value="offerings">Course offerings</TabsTrigger>
        <TabsTrigger value="all">All records</TabsTrigger>
      </TabsList>
      <TabsContent value="programs" className="flex flex-col gap-6">
        {table('programs')}
        {table('terms')}
      </TabsContent>
      <TabsContent value="courses">{table('courses')}</TabsContent>
      <TabsContent value="offerings">{table('offerings')}</TabsContent>
      <TabsContent value="all">
        <CatalogResourceGallery {...props} />
      </TabsContent>
    </Tabs>
  );
}
