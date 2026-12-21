import type { Metadata } from 'next';
import { InstructorHome } from '@outcometrik/academic';

export const metadata: Metadata = {
  title: 'My Courses & Mapping | Outcometrik',
};

export default function InstructorPage() {
  return (
    <>
      <InstructorHome />
    </>
  );
}
