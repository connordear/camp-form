import { expect, test } from "@playwright/test";
import {
  camperExists,
  cleanupRegistrationFixture,
  createPastYearPaidFixture,
  E2E_CAMP_NAME,
  E2E_CAMPER,
  registrationExists,
} from "./fixtures/registration";
import { authFile, USERS } from "./users";

// Summer camp across years: the hub and past registrations. The seeded
// `user` account has no campers of its own, so everything here comes from
// the fixtures.
test.use({ storageState: authFile("user") });

test.afterEach(async () => {
  await cleanupRegistrationFixture(USERS.user.email);
});

test.describe("deleting campers", () => {
  test("a camper with a paid past registration has no delete button", async ({
    page,
  }) => {
    await createPastYearPaidFixture(USERS.user.email);
    await page.goto("/registration/overview");
    await expect(
      page.locator(`input[value="${E2E_CAMPER.firstName}"]`),
    ).toBeVisible();

    // A camper added now can be deleted; the returning one cannot.
    await page.getByRole("button", { name: "Add Camper" }).click();
    await expect(
      page.getByRole("button", { name: "Delete Camper & Registrations" }),
    ).toHaveCount(1);
  });

  test("a save that leaves out a camper with a paid registration keeps them", async ({
    page,
  }) => {
    const { camperId, pastRegistrationId } = await createPastYearPaidFixture(
      USERS.user.email,
    );
    await page.goto("/registration/overview");
    await expect(
      page.locator(`input[value="${E2E_CAMPER.firstName}"]`),
    ).toBeVisible();

    // Rewrite the overview's save so it no longer lists the camper, as a
    // crafted request would.
    let rewritten = 0;
    await page.route("**/registration/overview", async (route) => {
      const request = route.request();
      if (request.method() !== "POST" || !request.headers()["next-action"]) {
        return route.continue();
      }
      const args = JSON.parse(request.postData() ?? "null");
      if (!Array.isArray(args) || !Array.isArray(args[0])) {
        return route.continue();
      }
      args[0] = args[0].filter((c: { id: string }) => c.id !== camperId);
      rewritten++;
      return route.continue({ postData: JSON.stringify(args) });
    });

    // Adding a camper triggers the auto-save. Named like the fixture camper
    // so cleanup removes it.
    await page.getByRole("button", { name: "Add Camper" }).click();
    await page
      .locator('input[name$="].firstName"]')
      .last()
      .fill(E2E_CAMPER.firstName);
    await page
      .locator('input[name$="].lastName"]')
      .last()
      .fill(E2E_CAMPER.lastName);

    await expect.poll(() => rewritten, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect(page.getByText(/Saved/).first()).toBeVisible();
    expect(await camperExists(camperId)).toBe(true);
    expect(await registrationExists(pastRegistrationId)).toBe(true);
  });
});

test("a past year's registration is not on Camp info", async ({ page }) => {
  await createPastYearPaidFixture(USERS.user.email);
  await page.goto("/registration/camp");
  await expect(
    page.getByRole("button", { name: /Save & Continue/ }),
  ).toBeVisible();
  await expect(page.getByText(E2E_CAMP_NAME)).toHaveCount(0);
});

test.describe("the hub", () => {
  test("shows this summer and past summers in their own sections", async ({
    page,
  }) => {
    const { year, pastYear } = await createPastYearPaidFixture(
      USERS.user.email,
      { registerThisYear: true },
    );
    await page.goto("/summer-camp");

    const thisSummer = page.getByRole("region", { name: `Summer ${year}` });
    await expect(thisSummer.getByText(E2E_CAMP_NAME)).toBeVisible();
    await expect(thisSummer.getByText("Incomplete")).toBeVisible();
    await expect(
      thisSummer.getByRole("link", { name: "Camp info" }),
    ).toHaveAttribute("href", /\/summer-camp\/camp#registration-/);
    await expect(
      thisSummer.getByRole("link", { name: "Continue registration" }),
    ).toBeVisible();

    const past = page.getByRole("region", { name: `Summer ${pastYear}` });
    await expect(past.getByText(E2E_CAMP_NAME)).toBeVisible();
    await expect(past.getByText("Paid", { exact: true })).toBeVisible();
    await expect(past.getByText("Paid $105.00")).toBeVisible();
  });

  test("prompts to register a returning camper with nothing this summer", async ({
    page,
  }) => {
    const { year, camperId } = await createPastYearPaidFixture(
      USERS.user.email,
    );
    await page.goto("/summer-camp");
    await expect(
      page.getByText(`${E2E_CAMPER.firstName} isn't registered for ${year} yet.`),
    ).toBeVisible();
    await page.getByRole("link", { name: "Register", exact: true }).click();
    await expect(page).toHaveURL(
      new RegExp(`/summer-camp/overview#camper-${camperId}$`),
    );
  });

  test("sends a family with no campers into the wizard", async ({ page }) => {
    await page.goto("/summer-camp");
    await expect(page).toHaveURL(/\/summer-camp\/overview$/);
  });
});
