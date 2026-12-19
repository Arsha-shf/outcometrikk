import type { Metadata } from 'next';
import { InstructorDashboard, InstructorHome } from '@outcometrik/academic';

export const metadata: Metadata = {
  title: 'My Courses & Mapping | Outcometrik',
};

export default function InstructorPage() {
  return (
    <>
      <InstructorHome />
      <InstructorDashboard />
    </>
  );
}
