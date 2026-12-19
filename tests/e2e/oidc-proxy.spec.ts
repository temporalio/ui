import { expect, type Page, test } from '@playwright/test';

test.use({
  baseURL: 'http://127.0.0.1:8083',
  storageState: { cookies: [], origins: [] },
});

const workflows = '/api/v1/namespaces/default/workflows';

async function expectProfile(page: Page, name: string) {
  await expect(
    page.getByRole('link', { name: 'e2e-workflow-1' }),
  ).toBeVisible();
  await page
    .getByTestId(/^(user-menu-trigger|nav-profile-button)$/)
    .filter({ visible: true })
    .click();
  const identity = page.getByTestId('user-display-name');
  await expect(identity).toBeVisible();
  await expect(identity).toHaveText(name);
  await expect(page.getByText(/^log out$/i)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('AuthUser'))).toBe(
    '{}',
  );
}

test('the proxy owns the session while the UI displays the verified user', async ({
  page,
}) => {
  test.slow();
  const localAuthRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    const headers = request.headers();
    if (
      path.startsWith('/auth/') ||
      path === '/login' ||
      'authorization' in headers ||
      'authorization-extras' in headers
    ) {
      localAuthRequests.push(path);
    }
  });

  expect((await page.request.get(workflows)).status()).toBe(401);
  await expect(await page.request.post('/gateway/login')).toBeOK();

  await page.goto('/namespaces/default/workflows');
  await expectProfile(page, 'Example User');

  await expect(await page.request.post('/gateway/renew')).toBeOK();
  await page.reload();
  await expectProfile(page, 'Updated User');
  expect(localAuthRequests).toEqual([]);

  await expect(await page.request.post('/gateway/logout')).toBeOK();
  expect((await page.request.get(workflows)).status()).toBe(401);
});
