import { ActionQueue } from './action-queue';
import type { CoordinatorDashboardData } from './api';
import { AttainmentChart } from './attainment-chart';
import { ReadinessMatrix } from './readiness-matrix';

export default { title: 'Academic/CoordinatorDashboard' };

const data: CoordinatorDashboardData = {
  programs: [],
  selected_program: 'p1',
  terms: [],
  selected_term: 't1',
  threshold: 70,
  active_po_set_version: 2,
  publication: null,
  outcomes: [
    {
      code: 'PO1',
      label: 'Problem solving',
      mean: '64.0',
      n: 20,
      population_size: 25,
      coverage: '0.8',
      mapped: true,
      below_target: true,
    },
    {
      code: 'PO2',
      label: 'Engineering design',
      mean: null,
      n: 0,
      population_size: 25,
      coverage: '0',
      mapped: false,
      below_target: false,
    },
  ],
  offerings: [
    {
      id: 'o1',
      course_id: 'c1',
      label: 'CSE 311-01',
      course_title: 'Demo course',
      programs: [],
      instructors: ['Demo Instructor'],
      enrolled: 25,
      grades: {
        total: 50,
        scored: 40,
        released: 30,
        unreleased: 10,
        absent: 2,
      },
      syllabus_status: 'draft',
      pending_syllabus_id: 's1',
      mapped_pos: [],
      po_means: [],
      stale_publication: true,
    },
  ],
  unoffered_courses: [],
  actions: [
    {
      kind: 'absent',
      offering_id: 'o1',
      offering_label: 'CSE 311-01',
      count: 2,
      syllabus_id: null,
      codes: [],
    },
  ],
};

export const Actions = { render: () => <ActionQueue data={data} /> };
export const Readiness = { render: () => <ReadinessMatrix data={data} /> };
export const Attainment = { render: () => <AttainmentChart data={data} /> };
