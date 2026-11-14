import { expect, type Page, test } from "@playwright/test";
import {
  camperExists,
  cleanupRegistrationFixture,
  createPastYearPaidFixture,
  E2E_CAMP_NAME,
  E2E_CAMPER,
  registrationExists,
} from "./fixtures/registration";
import { authFile, USERS } from "./users";

// Summer camp across years: the hub, past registrations, and a wizard that
// only asks about this summer's campers. The seeded `user` account has no
// campers of its own, so everything here comes from the fixtures.
test.use({ storageState: authFile("user") });

test.afterEach(async () => {
  await cleanupRegistrationFixture(USERS.user.email);
});

const camperName = `${E2E_CAMPER.firstName} ${E2E_CAMPER.lastName}`;

/** The wizard's side navigation link for a step. */
const stepLink = (page: Page, label: string) =>
  page
    .getByRole("navigation", { name: "Registration" })
    .getByRole("list")
    .getByRole("link", { name: new RegExp(`^${label}`) });

test.describe("deleting campers", () => {
  test("a camper with a paid past registration has no delete button", async ({
    page,
  }) => {
    await createPastYearPaidFixture(USERS.user.email);
    await page.goto("/summer-camp/overview");

    // They show as a single line until registered for this summer.
    const register = page.getByRole("button", {
      name: `Register ${camperName} for`,
    });
    await expect(register).toBeVisible();
    await register.click();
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
    await page.goto("/summer-camp/overview");
    await expect(
      page.getByRole("button", { name: `Register ${camperName} for` }),
    ).toBeVisible();

    // Rewrite the overview's save so it no longer lists the camper, as a
    // crafted request would.
    let rewritten = 0;
    await page.route("**/summer-camp/overview", async (route) => {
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
  await page.goto("/summer-camp/camp");
  await expect(page.getByText(/No campers are registered for/)).toBeVisible();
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

test.describe("a returning camper", () => {
  test("not registered this summer gets no forms and does not block Save & Continue", async ({
    page,
  }) => {
    await createPastYearPaidFixture(USERS.user.email);

    await page.goto("/summer-camp/overview");
    await page.getByRole("button", { name: /Save & Continue/ }).click();
    await expect(page).toHaveURL(/\/summer-camp\/camper$/);
    await expect(page.getByText(/No campers are registered for/)).toBeVisible();

    for (const step of ["medical-info", "emergency-contact"]) {
      await page.goto(`/summer-camp/${step}`);
      await expect(
        page.getByText(/No campers are registered for/),
      ).toBeVisible();
    }
  });

  test("registered again gets their forms back with last year's answers", async ({
    page,
  }) => {
    const { camperId } = await createPastYearPaidFixture(USERS.user.email);

    await page.goto("/summer-camp/overview");
    await page
      .getByRole("button", { name: `Register ${camperName} for` })
      .click();
    await page.getByRole("button", { name: /Save & Continue/ }).click();
    await expect(page).toHaveURL(/\/summer-camp\/camper$/);
    await expect(
      page.getByText(`${E2E_CAMPER.firstName} ${E2E_CAMPER.lastName}`).first(),
    ).toBeVisible();

    // The deep link opens their card, which starts folded when complete.
    await page.goto(`/summer-camp/medical-info#camper-${camperId}`);
    await expect(page.locator('input[value="123456789"]')).toBeVisible();
  });
});

test("a step's mark turns complete once its form is saved", async ({
  page,
}) => {
  const { thisYearRegistrationId } = await createPastYearPaidFixture(
    USERS.user.email,
    { registerThisYear: true },
  );

  // The hub's link opens this registration's card.
  await page.goto(`/summer-camp/camp#registration-${thisYearRegistrationId}`);
  const campInfo = stepLink(page, "Camp info");
  await expect(campInfo).toHaveAttribute("data-status", "not-started");
  await expect(stepLink(page, "Emergency contacts")).toHaveAttribute(
    "data-status",
    "complete",
  );

  await page.locator('input[name="parentSignature"]').fill("E2E Parent");
  await page.getByRole("button", { name: /Save & Continue/ }).click();
  await expect(page).toHaveURL(/\/summer-camp\/medical-info$/);
  await expect(campInfo).toHaveAttribute("data-status", "complete");
});

test.describe("last summer's medical info", () => {
  /** A returning camper registered this summer with everything else done. */
  const onlyMedicalLeft = () =>
    createPastYearPaidFixture(USERS.user.email, {
      registerThisYear: true,
      signed: true,
    });

  test("is shown read-only until confirmed, and blocks Save & Continue", async ({
    page,
  }) => {
    const { year } = await onlyMedicalLeft();
    await page.goto("/summer-camp/medical-info");

    const medicalInfo = stepLink(page, "Medical info");
    await expect(medicalInfo).toHaveAttribute("data-status", "not-started");
    await expect(page.getByText(`REVIEW FOR ${year}`)).toBeVisible();
    await expect(page.locator('input[value="123456789"]')).toBeDisabled();
    await expect(stepLink(page, "Payment")).not.toContainText("ready");

    await page.getByRole("button", { name: /Save & Continue/ }).click();
    await expect(page.getByText("1 form needs your attention")).toBeVisible();
    await expect(page).toHaveURL(/\/summer-camp\/medical-info$/);

    await page.getByRole("button", { name: "Still correct" }).click();
    await expect(medicalInfo).toHaveAttribute("data-status", "complete");
    await expect(stepLink(page, "Payment")).toContainText("1 ready");
    await page.getByRole("button", { name: /Save & Continue/ }).click();
    await expect(page).toHaveURL(/\/summer-camp\/emergency-contact$/);
  });

  test("edited and saved counts as confirmed", async ({ page }) => {
    await onlyMedicalLeft();
    await page.goto("/summer-camp/medical-info");

    await page.getByRole("button", { name: "Edit" }).click();
    const doctor = page.locator('input[value="Dr E2E"]');
    await expect(doctor).toBeEnabled();
    await doctor.fill("Dr Newdoc");
    await page.getByRole("button", { name: /Save & Continue/ }).click();
    await expect(page).toHaveURL(/\/summer-camp\/emergency-contact$/);
    await expect(stepLink(page, "Medical info")).toHaveAttribute(
      "data-status",
      "complete",
    );
  });

  test("an unconfirmed registration can't be paid for by URL", async ({
    page,
  }) => {
    const { thisYearRegistrationId } = await onlyMedicalLeft();
    await page.goto(
      `/summer-camp/checkout/payment?ids=${thisYearRegistrationId}`,
    );
    await expect(
      page.getByText("No valid registrations to pay for."),
    ).toBeVisible();
  });
});
