import type { Metadata } from 'next';
import { InstructorHome } from '@outcometrik/academic';

export const metadata: Metadata = { title: 'My courses | Outcometrik' };

export default function InstructorPage() {
  return <InstructorHome />;
}
