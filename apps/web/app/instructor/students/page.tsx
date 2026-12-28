import type { Metadata } from 'next';
import { InstructorStudents } from '@outcometrik/academic';

export const metadata: Metadata = { title: 'Students | Outcometrik' };

export default function InstructorStudentsPage() {
  return <InstructorStudents />;
}
