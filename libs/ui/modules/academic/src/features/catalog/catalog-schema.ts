import type { CatalogResource, CatalogRow } from './api';

export type CatalogData = Record<CatalogResource, CatalogRow[]>;

interface CatalogResourceDefinition {
  id: CatalogResource;
  label: string;
  description: string;
}

export const CATALOG_RESOURCES: CatalogResourceDefinition[] = [
  {
    id: 'departments',
    label: 'Department',
    description: 'Add a department to the institution.',
  },
  {
    id: 'programs',
    label: 'Program',
    description: 'Create a program under a department.',
  },
  {
    id: 'terms',
    label: 'Academic term',
    description: 'Add a term for the institution.',
  },
  {
    id: 'courses',
    label: 'Course',
    description: 'Add a catalog course owned by a department.',
  },
  {
    id: 'program-courses',
    label: 'Program course',
    description: 'Approve a course for a program before opening an offering.',
  },
  {
    id: 'offerings',
    label: 'Course offering',
    description: 'Open a course section for a program and term.',
  },
  {
    id: 'program-memberships',
    label: 'Program membership',
    description: 'Register a student account in a program.',
  },
  {
    id: 'instructor-assignments',
    label: 'Instructor assignment',
    description: 'Assign an instructor account to an offering.',
  },
  {
    id: 'enrollments',
    label: 'Enrollment',
    description: 'Enroll an active student account in an offering.',
  },
];

export const CATALOG_RESOURCE_COLUMNS: Record<
  CatalogResource,
  { key: string; label: string; numeric?: boolean; monospace?: boolean }[]
> = {
  departments: [
    { key: 'code', label: 'Code', monospace: true },
    { key: 'name', label: 'Department' },
  ],
  programs: [
    { key: 'code', label: 'Code', monospace: true },
    { key: 'title', label: 'Program' },
    { key: 'status', label: 'Status' },
  ],
  terms: [
    { key: 'year', label: 'Year', numeric: true },
    { key: 'season', label: 'Season' },
    { key: 'starts_at', label: 'Starts' },
    { key: 'ends_at', label: 'Ends' },
    { key: 'period', label: 'Period' },
  ],
  courses: [
    { key: 'code', label: 'Course code', monospace: true },
    { key: 'title', label: 'Course' },
    { key: 'credits', label: 'Credits', numeric: true },
    { key: 'ects', label: 'ECTS', numeric: true },
    { key: 'programs', label: 'Programs' },
    { key: 'active', label: 'Active' },
  ],
  'program-courses': [
    { key: 'program', label: 'Program' },
    { key: 'course', label: 'Course' },
    { key: 'status', label: 'Status' },
    { key: 'effective_from', label: 'Effective from' },
    { key: 'effective_to', label: 'Effective to' },
  ],
  offerings: [
    { key: 'program', label: 'Program' },
    { key: 'course', label: 'Course' },
    { key: 'section', label: 'Section' },
    { key: 'term', label: 'Term' },
    { key: 'programs', label: 'Course programs' },
    { key: 'status', label: 'Status' },
  ],
  'program-memberships': [
    { key: 'student_number', label: 'Student number', monospace: true },
    { key: 'user', label: 'Account ID', monospace: true },
    { key: 'program', label: 'Program' },
    { key: 'admitted_term', label: 'Admitted term' },
    { key: 'status', label: 'Status' },
  ],
  'instructor-assignments': [
    { key: 'user', label: 'Account ID', monospace: true },
    { key: 'offering', label: 'Offering' },
    { key: 'assignment_role', label: 'Assignment' },
  ],
  enrollments: [
    { key: 'student', label: 'Account ID', monospace: true },
    { key: 'offering', label: 'Offering' },
    { key: 'status', label: 'Status' },
    { key: 'attempt_number', label: 'Attempt', numeric: true },
  ],
};

export function isCatalogResource(value: string): value is CatalogResource {
  return CATALOG_RESOURCES.some((resource) => resource.id === value);
}

export const CATALOG_SELECT_VALUES: Record<
  string,
  { value: string; label: string }[]
> = {
  season: ['fall', 'spring', 'summer'].map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
  })),
  association: [
    { value: 'approved', label: 'Approved' },
    { value: 'proposed', label: 'Proposed' },
    { value: 'inactive', label: 'Inactive' },
  ],
  offering: [
    { value: 'active', label: 'Active' },
    { value: 'archived', label: 'Archived' },
  ],
  membership: ['active', 'inactive', 'graduated'].map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
  })),
  assignment: [
    { value: 'instructor', label: 'Instructor' },
    { value: 'assistant', label: 'Assistant' },
  ],
  enrollment: ['enrolled', 'completed', 'withdrawn', 'incomplete'].map(
    (value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }),
  ),
};

function textValue(row: CatalogRow, ...keys: string[]) {
  return keys
    .map((key) => row[key])
    .filter((value) => value !== undefined && value !== '')
    .join(' · ');
}

export function recordLabel(
  resource: CatalogResource,
  row: CatalogRow,
  data: CatalogData,
) {
  if (resource === 'program-courses') {
    const program = data.programs.find(
      (item) => item.id === String(row.program),
    );
    const course = data.courses.find((item) => item.id === String(row.course));
    return [
      textValue(program ?? ({} as CatalogRow), 'code', 'title'),
      textValue(course ?? ({} as CatalogRow), 'code', 'title'),
      row.status,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (resource === 'offerings') {
    const course = data.courses.find((item) => item.id === String(row.course));
    const term = data.terms.find((item) => item.id === String(row.term));
    return [
      textValue(course ?? ({} as CatalogRow), 'code', 'title'),
      row.section,
      textValue(term ?? ({} as CatalogRow), 'year', 'season'),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (resource === 'program-memberships') {
    const program = data.programs.find(
      (item) => item.id === String(row.program),
    );
    return [
      textValue(program ?? ({} as CatalogRow), 'code', 'title'),
      textValue(row, 'student_number', 'status'),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (resource === 'instructor-assignments' || resource === 'enrollments') {
    const offering = data.offerings.find(
      (item) => item.id === String(row.offering),
    );
    const accountId = row.user ?? row.student;
    return [
      textValue(offering ?? ({} as CatalogRow), 'section', 'id'),
      accountId === undefined ? '' : `Account ${accountId}`,
      textValue(row, 'assignment_role', 'status'),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return textValue(row, 'code', 'name', 'title', 'year', 'season', 'status');
}

export function optionsFor(resource: CatalogResource, data: CatalogData) {
  const getOptions = (
    key: CatalogResource,
    label: (row: CatalogRow) => string,
  ) => data[key].map((row) => ({ value: row.id, label: label(row) }));
  switch (resource) {
    case 'departments':
      return [
        {
          name: 'institution',
          label: 'Institution',
          options: [] as { value: string; label: string }[],
        },
      ];
    case 'programs':
      return [
        {
          name: 'department',
          label: 'Department',
          options: getOptions('departments', (row) =>
            textValue(row, 'code', 'name'),
          ),
        },
      ];
    case 'terms':
      return [
        {
          name: 'institution',
          label: 'Institution',
          options: [] as { value: string; label: string }[],
        },
      ];
    case 'courses':
      return [
        {
          name: 'home_department',
          label: 'Home department',
          options: getOptions('departments', (row) =>
            textValue(row, 'code', 'name'),
          ),
        },
      ];
    case 'program-courses':
      return [
        {
          name: 'program',
          label: 'Program',
          options: getOptions('programs', (row) =>
            textValue(row, 'code', 'title'),
          ),
        },
        {
          name: 'course',
          label: 'Course',
          options: getOptions('courses', (row) =>
            textValue(row, 'code', 'title'),
          ),
        },
      ];
    case 'offerings':
      return [
        {
          name: 'program',
          label: 'Program',
          options: getOptions('programs', (row) =>
            textValue(row, 'code', 'title'),
          ),
        },
        {
          name: 'course',
          label: 'Course',
          options: getOptions('courses', (row) =>
            textValue(row, 'code', 'title'),
          ),
        },
        {
          name: 'term',
          label: 'Term',
          options: getOptions('terms', (row) =>
            textValue(row, 'year', 'season'),
          ),
        },
      ];
    case 'program-memberships':
      return [
        {
          name: 'program',
          label: 'Program',
          options: getOptions('programs', (row) =>
            textValue(row, 'code', 'title'),
          ),
        },
        {
          name: 'admitted_term',
          label: 'Admitted term (optional)',
          options: getOptions('terms', (row) =>
            textValue(row, 'year', 'season'),
          ),
          optional: true,
        },
      ];
    case 'instructor-assignments':
    case 'enrollments':
      return [
        {
          name: 'offering',
          label: 'Offering',
          options: getOptions('offerings', (row) =>
            textValue(row, 'section', 'id'),
          ),
        },
      ];
  }
}

export function fieldsFor(resource: CatalogResource) {
  switch (resource) {
    case 'departments':
      return [
        ['code', 'Department code', 'text'],
        ['name', 'Department name', 'text'],
      ];
    case 'programs':
      return [
        ['code', 'Program code', 'text'],
        ['title', 'Program title', 'text'],
      ];
    case 'terms':
      return [
        ['year', 'Year', 'number'],
        ['season', 'Season', 'select:season'],
        ['starts_at', 'Starts on', 'date'],
        ['ends_at', 'Ends on', 'date'],
      ];
    case 'courses':
      return [
        ['code', 'Course code', 'text'],
        ['title', 'Course title', 'text'],
        ['ects', 'ECTS', 'number'],
        ['credits', 'Credits', 'number'],
      ];
    case 'program-courses':
      return [
        ['effective_from', 'Effective from', 'date'],
        ['effective_to', 'Effective to (optional)', 'date:optional'],
        ['status', 'Association status', 'select:association'],
      ];
    case 'offerings':
      return [
        ['section', 'Section', 'text'],
        ['status', 'Offering status', 'select:offering'],
      ];
    case 'program-memberships':
      return [
        ['user', 'Student account ID', 'number'],
        ['student_number', 'Student number', 'text'],
        ['status', 'Membership status', 'select:membership'],
      ];
    case 'instructor-assignments':
      return [
        ['user', 'Instructor account ID', 'number'],
        ['assignment_role', 'Assignment role', 'select:assignment'],
      ];
    case 'enrollments':
      return [
        ['student', 'Student account ID', 'number'],
        ['attempt_number', 'Attempt number', 'number'],
        ['status', 'Enrollment status', 'select:enrollment'],
      ];
  }
}

export function immutableFieldsFor(
  resource: CatalogResource,
): readonly string[] {
  switch (resource) {
    case 'departments':
      return ['institution'];
    case 'programs':
      return ['department'];
    case 'terms':
      return ['institution', 'year', 'season'];
    case 'courses':
      return ['home_department', 'code'];
    case 'program-courses':
      return ['program', 'course'];
    case 'offerings':
      return ['program', 'course', 'term'];
    case 'program-memberships':
      return ['program', 'user'];
    case 'instructor-assignments':
      return ['offering', 'user', 'assignment_role'];
    case 'enrollments':
      return ['offering', 'student'];
  }
}

export function defaultFor(resource: CatalogResource, name: string) {
  if (name === 'season') return 'fall';
  if (resource === 'program-courses' && name === 'status') return 'approved';
  if (resource === 'offerings' && name === 'status') return 'active';
  if (resource === 'program-memberships' && name === 'status') return 'active';
  if (resource === 'instructor-assignments' && name === 'assignment_role')
    return 'instructor';
  if (resource === 'enrollments' && name === 'status') return 'enrolled';
  return '';
}
