import { expect, test, type Page } from '@playwright/test';

const session = (user: object | null, roles: object[] = []) => ({
  user,
  scopes: [],
  roles,
});
const mockSession = (page: Page, json: object) =>
  page.route('**/api/auth/session/', (route) => route.fulfill({ json }));

test('signed out: shows the story and an entry point per role', async ({
  page,
}) => {
  await mockSession(page, session(null));
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Outcometrik', level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'How one grade becomes an outcome score',
    }),
  ).toBeVisible();
  const roles = page.locator('#roles');
  await expect(roles.getByRole('link')).toHaveCount(4);
  await expect(roles.getByRole('link', { name: /^Student/ })).toHaveAttribute(
    'href',
    '/login?next=%2Fstudent',
  );
});

test('signed in: only assigned workspaces open', async ({ page }) => {
  await mockSession(
    page,
    session(
      {
        id: 7,
        username: 'deniz',
        email: 'deniz@example.edu',
        first_name: 'Deniz',
        last_name: 'Aydın',
        is_active: true,
      },
      [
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
    ),
  );
  await page.goto('/');
  const roles = page.locator('#roles');
  await expect(roles.getByRole('link')).toHaveCount(1);
  await expect(roles.getByRole('link')).toHaveAttribute('href', '/student');
  await expect(roles.getByText('Not assigned')).toHaveCount(3);
});

test('supports keyboard navigation', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to main content' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});
