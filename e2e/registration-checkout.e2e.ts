import { expect, test } from "@playwright/test";
import {
  cleanupRegistrationFixture,
  createRegistrationFixture,
  E2E_CAMP_NAME,
  getRegistrationStatus,
} from "./fixtures/registration";
import { payWithTestCard } from "./fixtures/stripe-checkout";
import { authFile, USERS } from "./users";

// Pays for a camp registration with a Stripe test card and checks the
// webhook marks it registered. Needs `bun run stripe:listen` running.
test.use({ storageState: authFile("user") });

let registrationId: string;
let campDates: { startDate: string; endDate: string };

test.beforeEach(async () => {
  const fixture = await createRegistrationFixture(USERS.user.email);
  registrationId = fixture.registrationId;
  campDates = fixture;
});
test.afterEach(async () => {
  await cleanupRegistrationFixture(USERS.user.email);
});

test("checkout lists the camp's real dates", async ({ page }) => {
  // Regression: dates were shown a day early when the server ran west of UTC.
  const label = (d: string) =>
    new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
    });
  await page.goto("/summer-camp/checkout");
  await expect(
    page.getByRole("checkbox", { name: new RegExp(E2E_CAMP_NAME) }),
  ).toHaveAccessibleName(
    new RegExp(`${label(campDates.startDate)} - ${label(campDates.endDate)}`),
  );
});

test("a camp registration checkout completes and is marked registered", async ({
  page,
}) => {
  test.setTimeout(120_000);

  await page.goto("/summer-camp/checkout");
  await expect(
    page.getByRole("checkbox", { name: new RegExp(E2E_CAMP_NAME) }),
  ).toBeChecked();
  await page.getByRole("button", { name: /Go to Checkout/ }).click();
  await page.waitForURL(/\/summer-camp\/checkout\/payment/);

  await payWithTestCard(page, {
    email: USERS.user.email,
    returnUrl: /\/summer-camp\/checkout\/payment\/success/,
  });

  // The webhook arrives asynchronously via `stripe listen`.
  await expect
    .poll(async () => (await getRegistrationStatus(registrationId))?.status, {
      timeout: 30_000,
    })
    .toBe("registered");
  const { pricePaid } = (await getRegistrationStatus(registrationId)) ?? {};
  // $100.00 plus tax.
  expect(pricePaid).toBeGreaterThanOrEqual(10000);
});

test.describe("past the sign-up cutoff", () => {
  test.beforeEach(async () => {
    const fixture = await createRegistrationFixture(USERS.user.email, {
      startInDays: 3,
    });
    registrationId = fixture.registrationId;
  });

  test("a finished draft can't be paid online and says to call", async ({
    page,
  }) => {
    await page.goto("/summer-camp/checkout");
    await expect(page.getByText(E2E_CAMP_NAME)).toBeVisible();
    await expect(page.getByText("Sign-up closed")).toBeVisible();
    await expect(
      page.getByText(/Online sign-up for this camp has closed/),
    ).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: new RegExp(E2E_CAMP_NAME) }),
    ).toHaveCount(0);

    // The ids arrive in the URL, so the server refuses them too.
    await page.goto(`/summer-camp/checkout/payment?ids=${registrationId}`);
    await expect(
      page.getByText("No valid registrations to pay for."),
    ).toBeVisible();
  });
});
