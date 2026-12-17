import { redirect } from 'next/navigation';

export default function LegacyStudentSnapshotsPage(): never {
  redirect('/student/reports');
}
