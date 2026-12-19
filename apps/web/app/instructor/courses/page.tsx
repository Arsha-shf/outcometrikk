import type { Metadata } from 'next';
import { InstructorCourses } from '@outcometrik/academic';

export const metadata: Metadata = { title: 'My courses directory | Outcometrik' };

export default function InstructorCoursesPage() {
  return <InstructorCourses />;
}
