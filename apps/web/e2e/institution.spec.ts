import { expect, test } from '@playwright/test';

test('institution administrator reviews structure, creates accounts, manages access, and signs out', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/admin');
  await expect(
    page.getByRole('heading', { name: 'Sign in to continue.' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Go to sign in →' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole('heading', { name: 'Pick up where you left off' }),
  ).toBeVisible();
  await page
    .getByLabel('Institutional email', { exact: true })
    .fill('institution.admin');
  await page
    .getByLabel('Password', { exact: true })
    .fill('E2e-Admin-Password-2026!');
  await page.getByRole('button', { name: 'Continue to workspace' }).click();
  await expect(
    page.getByRole('heading', { name: 'Overview', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('main')).toContainText('Northbridge University');
  await page.getByRole('link', { name: 'Courses', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/academic\/courses$/);
  await page
    .getByRole('link', { name: 'Course offerings', exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/academic\/offerings$/);
  await expect(
    page.getByRole('row', { name: /CSE301 · Algorithms 01/ }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'All people', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users$/);
  for (const person of [
    { username: 'ada.student', role: 'student', name: 'Ada' },
    { username: 'grace.instructor', role: 'instructor', name: 'Grace' },
  ]) {
    await page
      .getByRole('button', { name: 'Create account', exact: true })
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('First name').fill(person.name);
    await dialog.getByLabel('Last name').fill('Test');
    await dialog
      .getByLabel('Institution email')
      .fill(`${person.username}@example.edu`);
    await dialog.getByLabel('Username', { exact: true }).fill(person.username);
    await dialog.getByLabel('Initial password').fill('Learner-Access-2026!');
    await dialog
      .getByRole('combobox', { name: 'Initial role', exact: true })
      .selectOption(person.role);
    await dialog
      .getByRole('button', { name: 'Create account', exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole('button', {
        name: `Manage access for ${person.username}`,
      }),
    ).toBeVisible();
  }
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  const coordinatorDialog = page.getByRole('dialog');
  await coordinatorDialog.getByLabel('First name').fill('Casey');
  await coordinatorDialog.getByLabel('Last name').fill('Coordinator');
  await coordinatorDialog
    .getByLabel('Institution email')
    .fill('casey.coordinator@example.edu');
  await coordinatorDialog
    .getByLabel('Username', { exact: true })
    .fill('casey.coordinator');
  await coordinatorDialog
    .getByLabel('Initial password')
    .fill('Orbit!Saffron42Quartz');
  await coordinatorDialog
    .getByRole('combobox', { name: 'Assign to', exact: true })
    .selectOption({ label: 'Computer Engineering · program' });
  await coordinatorDialog
    .getByRole('combobox', { name: 'Initial role', exact: true })
    .selectOption('program-coordinator');
  await coordinatorDialog
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(coordinatorDialog).toHaveCount(0);
  const search = page.getByRole('textbox', {
    name: 'Search by name, email, or username',
  });
  await search.fill('casey.coordinator');
  await page
    .getByRole('button', { name: 'Manage access for casey.coordinator' })
    .click();
  const coordinatorAccess = page.getByRole('dialog');
  await coordinatorAccess
    .getByRole('combobox', { name: 'Role', exact: true })
    .selectOption('instructor');
  await coordinatorAccess
    .getByRole('button', { name: 'Assign access →', exact: true })
    .click();
  await expect(coordinatorAccess).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Manage access for casey.coordinator' })
    .click();
  const coordinatorGrant = page.getByRole('dialog');
  await coordinatorGrant
    .getByRole('combobox', { name: 'Access type', exact: true })
    .selectOption('capability');
  await coordinatorGrant
    .getByRole('combobox', { name: 'Capabilities', exact: true })
    .click();
  const capabilityOptions = page.getByRole('listbox', {
    name: 'Capabilities',
  });
  await capabilityOptions
    .getByRole('option', { name: 'grades.export' })
    .click();
  await capabilityOptions
    .getByRole('option', { name: 'outcomes.view' })
    .click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await coordinatorGrant
    .getByRole('button', { name: 'Assign access →', exact: true })
    .click();
  await expect(coordinatorGrant).toHaveCount(0);
  await search.fill('ada.student');
  await expect(
    page.getByRole('button', { name: 'Manage access for grace.instructor' }),
  ).toHaveCount(0);
  await expect(search).toBeFocused();
  await search.fill('');
  await expect(
    page.getByRole('button', { name: 'Manage access for grace.instructor' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Manage access for ada.student' })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Revoke student/ })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Account membership persists after its last role is revoked, so access can be restored.
  await page
    .getByRole('button', { name: 'Manage access for ada.student' })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('combobox', { name: 'Role', exact: true })
    .selectOption('student');
  await page
    .getByRole('button', { name: 'Assign access →', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Manage access for grace.instructor' })
    .click();
  await page
    .getByRole('combobox', { name: 'Access type', exact: true })
    .selectOption('capability');
  await page
    .getByRole('combobox', { name: 'Capabilities', exact: true })
    .click();
  const releaseOptions = page.getByRole('listbox', { name: 'Capabilities' });
  await releaseOptions.getByRole('option', { name: 'grades.release' }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page
    .getByRole('button', { name: 'Assign access →', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('1 direct grant', { exact: true })).toBeVisible();
  await page.screenshot({
    path: '/tmp/outcometrik-institution-dashboard.png',
    fullPage: true,
  });
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  const quickActions = page.getByRole('navigation', { name: 'Quick actions' });
  await expect(
    quickActions.getByRole('button', { name: 'Grant direct capability' }),
  ).toBeVisible();
  await expect(
    quickActions.getByRole('button', { name: 'Import roster CSV' }),
  ).toBeVisible();
  await expect(
    quickActions.getByRole('link', { name: 'Create offering' }),
  ).toBeVisible();
  const grants = page.getByText('capability.granted', { exact: true });
  await expect(grants).toHaveCount(3);
  await page.getByLabel('Action category').selectOption('role.assign');
  await expect(grants).toHaveCount(0);
  await expect(
    page.getByText('role.assigned', { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await expect(grants).toHaveCount(3);
  await page
    .getByRole('button', { name: 'Sign out', exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/login$/);
  await page
    .getByLabel('Institutional email', { exact: true })
    .fill('ada.student');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Learner-Access-2026!');
  await page.getByRole('button', { name: 'Continue to workspace' }).click();
  await expect(page).toHaveURL(/\/student$/);
  await expect(
    page.getByRole('heading', { name: 'Program Outcome profile', exact: true }),
  ).toBeVisible();
  await page.goto('/admin');
  await expect(
    page.getByRole('heading', { name: 'Administrator access required' }),
  ).toBeVisible();
  await page.goto('/student');
  await expect(
    page.getByRole('heading', { name: 'Program Outcome profile', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Sign out', exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/login$/);
  await page
    .getByLabel('Institutional email', { exact: true })
    .fill('grace.instructor');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Learner-Access-2026!');
  await page.getByRole('button', { name: 'Continue to workspace' }).click();
  await expect(page).toHaveURL(/\/instructor$/);
  await expect(
    page.getByRole('heading', { name: 'My courses', exact: true }),
  ).toBeVisible();
  await page.goto('/admin');
  await expect(
    page.getByRole('heading', { name: 'Administrator access required' }),
  ).toBeVisible();
  await page.goto('/instructor');
  await page
    .getByRole('button', { name: 'Sign out', exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/login$/);
  await page
    .getByLabel('Institutional email', { exact: true })
    .fill('casey.coordinator');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Orbit!Saffron42Quartz');
  await page.getByRole('button', { name: 'Continue to workspace' }).click();
  await expect(page).toHaveURL(/\/coordinator$/);
  await expect(
    page.getByRole('heading', { name: 'Coordinator dashboard' }),
  ).toBeVisible();
  await page.goto('/coordinator/courses');
  await page.getByText('Roster, PO sets and accounts').click();
  await expect(
    page.getByRole('heading', { name: 'Academic roster' }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
