'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Avatar,
  AvatarFallback,
  ErrorState,
  PageHeader,
  RecordDataTable,
  Skeleton,
  StatusDot,
} from '@outcometrik/ui';
import { AcademicQuery } from '../academic-query';
import { getInstructorWorkspace } from './api';

type StudentRecord = {
  key: string;
  name: string;
  email?: string;
  studentNumber?: string | null;
  status: string;
  courses: Array<{ id: string; label: string; enrollmentId: string }>;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts.at(-1)?.[0] ?? ''}`.toUpperCase();
}

function useInstructorStudents() {
  return useQuery({
    queryKey: ['instructor', 'students'],
    queryFn: ({ signal }) => getInstructorWorkspace(signal),
  });
}

function StudentRows({ rows }: { rows: StudentRecord[] }) {
  return (
    <RecordDataTable
      rows={rows}
      caption="Students across assigned courses"
      itemLabel="students"
      searchLabel="Search students"
      getRowId={(row) => row.key}
      getSearchText={(row) =>
        [
          row.name,
          row.email,
          row.studentNumber,
          ...row.courses.map((course) => course.label),
        ]
          .filter(Boolean)
          .join(' ')
      }
      filters={[
        {
          key: 'status',
          label: 'Status',
          value: (row) => row.status,
        },
      ]}
      defaultSort={{ key: 'name', direction: 'asc' }}
      columns={[
        {
          key: 'name',
          header: 'Student',
          rowHeader: true,
          value: (row) => row.name,
          cell: (row) => (
            <div className="flex min-w-52 items-center gap-3">
              <Avatar size="sm" className="size-8 shrink-0">
                <AvatarFallback className="bg-muted text-xs font-semibold text-muted-foreground">
                  {initials(row.name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-medium">{row.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {row.email ?? 'No email on file'}
                </p>
              </div>
            </div>
          ),
        },
        {
          key: 'studentNumber',
          header: 'Student ID',
          value: (row) => row.studentNumber ?? '',
          cell: (row) => (
            <span className="font-mono text-xs tabular-nums">
              {row.studentNumber ?? '—'}
            </span>
          ),
        },
        {
          key: 'status',
          header: 'Status',
          value: (row) => row.status,
          cell: (row) => (
            <StatusDot
              label={row.status}
              variant={row.status === 'enrolled' ? 'success' : 'neutral'}
              className="capitalize"
            />
          ),
        },
        {
          key: 'courses',
          header: 'Courses',
          value: (row) => row.courses.length,
          numeric: true,
          cell: (row) => (
            <div className="flex max-w-64 flex-wrap justify-end gap-1">
              {row.courses.map((course) => (
                <Link
                  key={course.id}
                  href={`/instructor/courses/${encodeURIComponent(course.id)}/students?student=${encodeURIComponent(course.enrollmentId)}`}
                  className="rounded border px-1.5 py-0.5 text-xs underline-offset-2 hover:underline"
                >
                  {course.label}
                </Link>
              ))}
            </div>
          ),
        },
      ]}
      emptyMessage="No students are enrolled in your assigned courses."
    />
  );
}

export function InstructorStudents() {
  const query = useInstructorStudents();
  const rows = useMemo(() => {
    const students = new Map<string, StudentRecord>();
    for (const offering of query.data?.offerings ?? []) {
      for (const student of offering.roster) {
        const key =
          student.student_id === undefined
            ? student.enrollment_id
            : String(student.student_id);
        const existing = students.get(key);
        if (existing) {
          if (!existing.courses.some((course) => course.id === offering.id)) {
            existing.courses.push({
              id: offering.id,
              label: offering.label,
              enrollmentId: student.enrollment_id,
            });
          }
          continue;
        }
        students.set(key, {
          key,
          name: student.name,
          email: student.email,
          studentNumber: student.student_number,
          status: student.status,
          courses: [
            {
              id: offering.id,
              label: offering.label,
              enrollmentId: student.enrollment_id,
            },
          ],
        });
      }
    }
    return [...students.values()];
  }, [query.data]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Students"
        description="All students enrolled in your assigned courses."
      />
      <AcademicQuery query={query}>
        <AcademicQuery.Loading>
          <Skeleton className="h-80 w-full" />
        </AcademicQuery.Loading>
        <AcademicQuery.Error>
          <ErrorState
            title="Could not load students"
            message="Check your connection and try again."
            onRetry={() => void query.refetch()}
          />
        </AcademicQuery.Error>
        <AcademicQuery.Ready>
          <StudentRows rows={rows} />
        </AcademicQuery.Ready>
      </AcademicQuery>
    </div>
  );
}
