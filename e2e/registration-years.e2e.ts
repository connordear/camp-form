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

// Summer camp across years: the tabs, past registrations, and a
// registration flow that only asks about this year's campers. The seeded `user` account has no
// campers of its own, so everything here comes from the fixtures.
test.use({ storageState: authFile("user") });

test.afterEach(async () => {
  await cleanupRegistrationFixture(USERS.user.email);
});

const camperName = `${E2E_CAMPER.firstName} ${E2E_CAMPER.lastName}`;

/** A step in the registration flow's step bar. */
const stepLink = (page: Page, label: string) =>
  page
    .getByRole("navigation", { name: "Registration steps" })
    .getByRole("list")
    .getByRole("link", { name: new RegExp(label) });

/** One of the summer camp tabs. */
const tab = (page: Page, label: string) =>
  page
    .getByRole("navigation", { name: "Summer camp" })
    .getByRole("link", { name: label });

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
    // crafted request would, and note how the server answers it.
    const statuses: number[] = [];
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
      const response = await route.fetch({ postData: JSON.stringify(args) });
      statuses.push(response.status());
      return route.fulfill({ response });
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

    // The server refuses the whole save rather than delete a paid camper.
    await expect
      .poll(() => statuses.length, { timeout: 15_000 })
      .toBeGreaterThan(0);
    expect(statuses[0]).toBe(500);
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

test.describe("the tabs", () => {
  test("Overview is the flow's first step, Past registrations the years before", async ({
    page,
  }) => {
    const { year, pastYear } = await createPastYearPaidFixture(
      USERS.user.email,
      { registerThisYear: true },
    );
    await page.goto("/summer-camp");
    await expect(page).toHaveURL(/\/summer-camp\/overview$/);
    await expect(tab(page, "Overview")).toHaveAttribute("aria-current", "page");
    await expect(stepLink(page, "Campers & camps")).toHaveAttribute(
      "aria-current",
      "step",
    );

    await tab(page, "Past registrations").click();
    await expect(page).toHaveURL(/\/summer-camp\/past$/);
    const past = page.getByRole("region", { name: `${pastYear} camps` });
    await expect(past.getByText(E2E_CAMP_NAME)).toBeVisible();
    await expect(past.getByText("Paid", { exact: true })).toBeVisible();
    await expect(past.getByText("Paid $105.00")).toBeVisible();
    await expect(
      page.getByRole("region", { name: `${year} camps` }),
    ).toHaveCount(0);
  });

  test("are on the registration flow too, under Overview", async ({ page }) => {
    await createPastYearPaidFixture(USERS.user.email, {
      registerThisYear: true,
    });
    await page.goto("/summer-camp/camp");
    await expect(tab(page, "Overview")).toHaveAttribute("aria-current", "page");
    await expect(stepLink(page, "Camp info")).toHaveAttribute(
      "aria-current",
      "step",
    );
  });

  test("Campers shows every camper, registered this year or not", async ({
    page,
  }) => {
    const { camperId, year } = await createPastYearPaidFixture(
      USERS.user.email,
    );
    await page.goto("/summer-camp/campers");
    await expect(tab(page, "Campers")).toHaveAttribute("aria-current", "page");

    const camper = page.getByRole("region", { name: camperName });
    await expect(camper).toBeVisible();
    await expect(page.locator(`#camper-${camperId}`)).toBeVisible();
    // Not coming this summer, so their medical info isn't up for review.
    await expect(page.locator(`#medical-${camperId}`)).toBeVisible();
    await expect(camper.getByText(`REVIEW FOR ${year}`)).toHaveCount(0);

    // Clicking anywhere on a card's header opens and closes it.
    const card = page.locator(`#camper-${camperId}`);
    const toggle = card.getByRole("button", { name: /(Collapse|Expand) section/ });
    const before = await toggle.getAttribute("aria-label");
    await card.getByText(camperName, { exact: true }).click();
    await expect(toggle).not.toHaveAttribute("aria-label", before ?? "");
    await card.getByText(camperName, { exact: true }).click();
    await expect(toggle).toHaveAttribute("aria-label", before ?? "");
  });

  test("Campers asks to review medical info for a camper coming this summer", async ({
    page,
  }) => {
    const { year } = await createPastYearPaidFixture(USERS.user.email, {
      registerThisYear: true,
    });
    await page.goto("/summer-camp/campers");
    await expect(
      page
        .getByRole("region", { name: camperName })
        .getByText(`REVIEW FOR ${year}`),
    ).toBeVisible();
  });

  test("Contacts lists the family's emergency contacts", async ({ page }) => {
    await createPastYearPaidFixture(USERS.user.email);
    await page.goto("/summer-camp/contacts");
    await expect(tab(page, "Contacts")).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("780-555-0101")).toBeVisible();
    await expect(page.getByText("780-555-0102")).toBeVisible();
    await expect(
      page.getByText(`Listed for ${E2E_CAMPER.firstName}`).first(),
    ).toBeVisible();
    // The per-camper assignment cards stay in the registration flow.
    await expect(page.getByText(/^Emergency Contacts - /)).toHaveCount(0);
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
    await page.goto(`/summer-camp/medical-info#medical-${camperId}`);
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
  // Nothing is ready to pay yet.
  await expect(stepLink(page, "Payment")).toHaveAccessibleName(/locked/);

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
    await expect(stepLink(page, "Payment")).toHaveAccessibleName(/locked/);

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
