import { expect, test } from "@playwright/test";
import {
  camperExists,
  cleanupRegistrationFixture,
  createPastYearDraftFixture,
  createRegistrationFixture,
  E2E_CAMPER,
  getRegistrationStatus,
  registrationExists,
} from "./fixtures/registration";
import { authFile, USERS } from "./users";

const camperName = `${E2E_CAMPER.firstName} ${E2E_CAMPER.lastName}`;

let registrationId: string;
let year: number;

test.beforeEach(async () => {
  // Past the cutoff: the family can't pay online and has called the office.
  const fixture = await createRegistrationFixture(USERS.user.email, {
    startInDays: 3,
  });
  registrationId = fixture.registrationId;
  year = fixture.year;
});
test.afterEach(async () => {
  await cleanupRegistrationFixture(USERS.user.email);
});

test.describe("as admin", () => {
  test.use({ storageState: authFile("admin") });

  test("drafts stay out of Registrations and show in Drafts", async ({
    page,
  }) => {
    await page.goto(
      `/admin/${year}/registrations?search=${E2E_CAMPER.lastName}`,
    );
    await expect(
      page.getByRole("heading", { name: "Registrations", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("row", { name: new RegExp(camperName) }),
    ).toHaveCount(0);

    await page.goto(`/admin/${year}/drafts`);
    const row = page.getByRole("row", { name: new RegExp(camperName) });
    await expect(row).toContainText(USERS.user.email);
    await expect(row).toContainText("5/5 steps");
    await expect(row).toContainText("Next: Payment");
    await expect(row).toContainText("Sign-up closed");
  });

  test("registering a late draft by hand with a balance to pay at camp", async ({
    page,
  }) => {
    await page.goto(`/admin/${year}/drafts`);
    await page
      .getByRole("row", { name: new RegExp(camperName) })
      .getByRole("button", { name: "Register" })
      .click();

    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Received now").fill("40");
    await expect(dialog.getByLabel("Still owing (pay at camp)")).toHaveValue(
      "60.00",
    );
    await dialog.getByLabel("Office note").fill("E-transfer, rest at drop-off");
    await dialog.getByRole("button", { name: "Register" }).click();
    await expect(dialog).toBeHidden();

    expect(await getRegistrationStatus(registrationId)).toMatchObject({
      status: "registered",
      pricePaid: 4000,
      amountOwing: 6000,
      paidOffline: true,
      adminNotes: "E-transfer, rest at drop-off",
    });

    await page.goto(
      `/admin/${year}/registrations?search=${E2E_CAMPER.lastName}`,
    );
    await expect(
      page.getByRole("row", { name: new RegExp(camperName) }),
    ).toContainText("Owes $60.00");
  });
});

test.describe("last summer's drafts", () => {
  test.use({ storageState: authFile("admin") });

  test("deleting ended drafts keeps the camper for this year", async ({
    page,
  }) => {
    // Replaces this file's fixture with an unpaid draft from last summer.
    const past = await createPastYearDraftFixture(USERS.user.email);

    await page.goto(`/admin/${past.year}/drafts`);
    // Ended drafts are hidden by default but still counted.
    await expect(
      page.getByRole("row", { name: new RegExp(camperName) }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: /Delete ended drafts \(\d+\)/ })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete" })
      .click();
    await expect(page.getByText(/Deleted \d+ drafts?/)).toBeVisible();

    expect(await registrationExists(past.registrationId)).toBe(false);
    expect(await camperExists(past.camperId)).toBe(true);
  });
});

test.describe("as staff", () => {
  test.use({ storageState: authFile("staff") });

  test("can see drafts but not register them", async ({ page }) => {
    await page.goto(`/admin/${year}/drafts`);
    await expect(
      page.getByRole("row", { name: new RegExp(camperName) }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Register" })).toHaveCount(
      0,
    );
  });
});
