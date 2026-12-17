import type { Metadata } from 'next';
import { InstructorDashboard } from '@outcometrik/academic';

export const metadata: Metadata = {
  title: 'My Courses & Mapping | Outcometrik',
};

export default function InstructorPage() {
  return <InstructorDashboard />;
}
