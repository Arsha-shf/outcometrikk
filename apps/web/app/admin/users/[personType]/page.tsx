import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { UsersAccessAdmin } from '@outcometrik/access/admin';

const PERSON_TYPES = {
  students: { role: 'student', title: 'Students' },
  instructors: { role: 'instructor', title: 'Instructors' },
  coordinators: { role: 'coordinator', title: 'Coordinators' },
} as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ personType: string }>;
}): Promise<Metadata> {
  const { personType } = await params;
  const page = PERSON_TYPES[personType as keyof typeof PERSON_TYPES];
  return {
    title: page ? `${page.title} | Administration` : 'People | Administration',
  };
}

export default async function AdminPeopleTypePage({
  params,
}: {
  params: Promise<{ personType: string }>;
}) {
  const { personType } = await params;
  const page = PERSON_TYPES[personType as keyof typeof PERSON_TYPES];
  if (!page) notFound();
  return <UsersAccessAdmin initialRole={page.role} />;
}
