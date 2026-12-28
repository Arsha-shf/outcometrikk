import { expect, test, type Page } from '@playwright/test';

const PUB_ID = '11111111-1111-4111-8111-111111111111';
const HASH = 'ab12cd34ef56'.repeat(5) + 'ab12';

async function mockStudent(page: Page) {
  await page
    .context()
    .addCookies([
      { name: 'csrftoken', value: 'token', url: 'http://127.0.0.1:3000' },
    ]);
  await page.route('**/api/auth/session/', (route) =>
    route.fulfill({
      json: {
        user: {
          id: 7,
          username: 'deniz.aydin@live.acibadem.edu.tr',
          email: 'deniz.aydin@live.acibadem.edu.tr',
          first_name: 'Deniz',
          last_name: 'Aydın',
          is_active: true,
        },
        scopes: [],
        roles: [
          {
            role: 'student',
            scope: {
              id: 'o1',
              kind: 'offering',
              label: 'CSE 311',
              parent_id: null,
            },
          },
        ],
      },
    }),
  );
  await page.route('**/api/v1/publications/', (route) =>
    route.fulfill({
      json: {
        results: [
          {
            id: PUB_ID,
            program: 'p1',
            program_code: 'CSE-BS',
            program_title: 'B.S. Computer Engineering',
            offering: null,
            offering_label: null,
            term: 't1',
            term_label: '2026 Fall',
            run: '22222222-2222-4222-8222-222222222222',
            scope_kind: 'program',
            series_version: 1,
            po_set_version: 1,
            audience: 'student',
            input_hash: HASH,
            rounding_policy: 'ROUND_HALF_UP',
            attainment_threshold: 60.0,
            published_at: '2026-12-01T10:00:00Z',
            stale: false,
            program_outcomes: Array.from({ length: 11 }, (_, i) => ({
              code: `PO${i + 1}`,
              label: `Outcome ${i + 1}`,
              description: '',
              ordering: i + 1,
            })),
          },
        ],
      },
    }),
  );
  await page.route(
    `**/api/v1/publications/${PUB_ID}/student-profile/`,
    (route) =>
      route.fulfill({
        json: {
          measured_count: 1,
          items: Array.from({ length: 11 }, (_, index) => {
            const code = `PO${index + 1}`;
            if (code !== 'PO1') {
              return {
                code,
                label: `Outcome ${index + 1}`,
                description: '',
                status: 'NOT_ASSESSED',
                status_label: 'Not assessed',
                value: null,
                display_value: '—',
                coverage_percent: null,
                coverage_display: '—',
                below_target: false,
                target_status: 'Not assessed',
                numerator: null,
                denominator: null,
                formula: '',
                level: null,
                courses: [],
                learning_outcomes: [],
                missing: [],
                exemptions: [],
                source_revisions: [],
              };
            }
            return {
              code,
              label: 'Outcome 1',
              description: '',
              status: 'OK',
              status_label: 'Measured',
              value: 86.9,
              display_value: '86.9',
              coverage_percent: 100,
              coverage_display: '100%',
              below_target: false,
              target_status: 'At/above target',
              numerator: '86.9',
              denominator: '1',
              formula: 'Σ (weight × source_score) / Σ (weight)',
              level: 'cumulative_po',
              courses: [
                {
                  course_code: 'CSE 311',
                  offering_id: 'o1',
                  term: '2026 Fall',
                  syllabus_id: null,
                  syllabus_version: 1,
                  attempt_number: 1,
                  weight: '5',
                  course_po_status: 'OK',
                  course_po_value: '85.0',
                  value: '85.0',
                  lo_contributions: [
                    {
                      lo_code: 'LO1',
                      learning_outcome_id: null,
                      weight: '4',
                      value: '86.0',
                      lo_status: 'OK',
                      numerator: '344',
                      denominator: '4',
                      missing: [],
                      exemptions: [],
                      assessment_contributions: [
                        {
                          assessment_code: 'Midterm',
                          weight: '1',
                          points_earned: '43',
                          points_possible: '50',
                          normalized_score: '86.0',
                          grade_state: 'scored',
                          grade_version: 1,
                          batch_released_at: '2026-12-01T00:00:00Z',
                        },
                      ],
                    },
                    {
                      lo_code: 'LO2',
                      learning_outcome_id: null,
                      weight: '3',
                      value: '82.9',
                      lo_status: 'OK',
                      numerator: '248.7',
                      denominator: '3',
                      missing: [],
                      exemptions: [],
                      assessment_contributions: [],
                    },
                  ],
                },
              ],
              learning_outcomes: [],
              missing: [],
              exemptions: [],
              source_revisions: ['Policy v1'],
            };
          }),
        },
      }),
  );
}

test('student reviews PO profile, evidence trace, and table view', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mockStudent(page);
  await page.goto('/student');

  await expect(page.getByText('Verified immutable snapshot')).toBeVisible();
  await expect(page.getByRole('link', { name: 'My courses' })).toBeVisible();
  for (const code of ['PO8', 'PO9', 'PO10', 'PO11']) {
    await expect(
      page.getByRole('button', { name: new RegExp(`^${code}: not assessed`) }),
    ).toBeVisible();
  }

  const po1 = page.getByRole('button', { name: /^PO1: 86\.9 out of 100/ });
  await po1.click();
  const drawer = page.getByRole('dialog', { name: 'PO1 evidence trace' });
  await expect(drawer).toBeVisible();
  for (const value of ['86.0', '82.9', '85.0', '86.9']) {
    await expect(drawer).toContainText(value);
  }
  await expect(drawer).toContainText('ROUND_HALF_UP');
  await expect(drawer).toContainText(HASH);
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(po1).toBeFocused();

  await page.getByRole('tab', { name: 'Data table view' }).click();
  await expect(page.getByRole('table')).toContainText('— Not assessed');
  await page
    .getByRole('button', { name: 'Inspect evidence for PO1', exact: true })
    .focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('dialog', { name: 'PO1 evidence trace' }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('student sees highlights and their own outcome map on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockStudent(page);
  await page.goto('/student');

  await expect(
    page.getByRole('heading', {
      name: 'Your one assessed outcome meets the 60 target',
    }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Outcome map' }).click();
  await expect(page.getByText('Your grade: 43 / 50')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test('student reports list manifest hashes and exports', async ({ page }) => {
  await mockStudent(page);
  const response = await page.goto('/student/reports');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();
  await page.getByRole('button', { name: /^Export actions for/ }).click();
  await expect(
    page.getByRole('menuitem', { name: 'Export CSV' }),
  ).toBeEnabled();
  await expect(
    page.getByRole('menuitem', { name: 'Export PDF' }),
  ).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(
    page.getByText(HASH.slice(0, 12), { exact: false }),
  ).toBeVisible();
});

test('student snapshots legacy route is not available', async ({ page }) => {
  await mockStudent(page);
  const response = await page.goto('/student/snapshots');
  expect(response?.status()).toBe(404);
});
