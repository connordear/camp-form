# Summer registration across years — implementation plan

Branch: `feat/registration-year-ux` (based on `feat/campground-booking`).

This plan changes how families see and manage summer camp registrations once the app holds more than one year of data. It is written to be implemented by someone (or an agent) who has not seen the discussion that produced it. Work one phase at a time.

## 1. The problem

The registration flow was built for a single summer. Two recent fixes (`ff38227`, `e381f34`) made the overview and checkout use the upcoming camp year, but the rest of the flow does not know about years, and families have nowhere to see what they registered for before.

"Upcoming camp year" means `getUpcomingCampYear()` in `src/lib/services/home-service.ts`: the earliest year with a camp that has not ended. It is `null` when no future camps exist (after the last camp ends and before an admin creates next year's camps).

### What each page does today

| Page | Year handling today | Problem |
|---|---|---|
| `/registration` | Redirects to the overview | No landing page; "My Registrations" in the user menu opens an edit form |
| Overview | Upcoming year only; lists every camper the family ever added | Past registrations are invisible. With no upcoming year, "Add Camp" is disabled with no explanation. Welcome copy says the forms "have been updated this year" |
| Camper Info, Medical Info, Emergency Contacts | No year concept; show every camper | A camper who is not attending this year still gets a form on each step, and an invalid one blocks Save & Continue (`saveAllForms` validates every form on the page) |
| Camp Info | **All years** (`getRegistrationDetailsForUser` has no year filter) | Past registrations appear as editable cards with no year in the title, and `saveRegistrationDetails` will overwrite a past year's signature |
| Checkout | Upcoming year only | Fine |
| Payment success | Redirects to the overview form | Should land on a confirmation of what is now registered |
| Home card | Counts for the upcoming year | Promises "look back at past registrations", which no page offers |

### Data-loss bug to fix first

`saveRegistrationsForUser` (`src/app/registration/overview/actions.ts`) deletes every camper missing from the submitted form, and `registrations.camper_id` cascades on delete. The delete button is hidden only when the camper has a non-draft registration **in the form**, and the form now holds only the upcoming year. So a camper who attended in 2026 and has nothing yet for 2027 shows the delete button, and deleting them removes their paid 2026 registrations, details and medical info. The server has no guard at all.

## 2. Should families get the admin's year selector?

No. Borrow two ideas from the admin panel, but not the selector.

How admin works: every Camp page lives under `/admin/[year]/…`, and a `Select` in the sidebar (`src/app/admin/components/year-selector.tsx`) swaps the year segment. That suits staff, because each admin page is a table of one year's records and staff routinely compare years.

Why it does not suit families:

- A family has one live task (register for the coming summer) and one occasional task (look back). A year selector makes every wizard step year-scoped, and invites a parent into a read-only copy of last year's six-step form.
- Campers, medical info, addresses and emergency contacts are not per-year data. Only registrations and their details are. A year switch on those steps would change nothing.
- Only one year is ever editable, so a year in the URL adds routes, redirects and Stripe return URLs for no gain.

What to borrow:

- **The year is always stated.** Admin never leaves the year implicit. The family flow should say "Summer 2027" in the wizard header, on the hub and on every registration row.
- **A list page as the home of the section.** Admin lands on a registrations table. The closer family-facing model already exists in this branch: `/campground/bookings` groups a guest's bookings into Upcoming, Past, and Cancelled sections. Summer camp should get the same kind of page.

### What current camp registration portals do

A short review of commercial camp portals and form-design guidance (sources at the end) found four patterns worth copying. Most of the sources are vendor pages, so treat them as common practice, not research.

| Pattern | Seen in | What we take from it |
|---|---|---|
| A household dashboard is the home page: add campers, register, pay and finish forms from one place | iCampPro, CampBrain portals | The hub in section 3 |
| Required forms are listed under each registration with their status, and the dashboard flags what is incomplete | CampBrain ("View Details" under each registration), US Sports Camps ("health forms incomplete") | Each hub row lists its missing steps and links straight to the right camper's card |
| Returning families confirm what changed instead of re-entering it | Regpack, Camp Discovery | "Review for 2027" in Phase 3 |
| Longer flows use a vertical step list with named steps and a status mark per step; phones get a compact "Step 2 of 6" | Visa design system, UXPin, Lollypop | The side navigation in section 3 |

One caution from the same guidance: only show step status that is accurate. Ours can be, because `getRegistrationCompleteness` already computes it on the server.

## 3. Target design

### Routes

| Route | Purpose |
|---|---|
| `/registration` | New hub: "My registrations". This summer at the top, past summers below |
| `/registration/overview` … `/registration/checkout` | The wizard, unchanged URLs, always for the upcoming year |

Layouts:

- `src/app/registration/layout.tsx` holds the side navigation for the whole section, hub included.
- The wizard pages move into a route group, `src/app/registration/(wizard)/`, whose layout adds the Save & Continue button. URLs do not change. (Today the button would also appear on `/registration`, because any path it does not recognise counts as "before the first step".)

### Side navigation (vertical tabs)

Replace the horizontal button group (`src/components/nav/registration-nav.tsx`) with a vertical list in the same style as `src/app/campground/campground-tabs.tsx`, so the two halves of the site look alike:

```
My registrations

SUMMER 2027
✓  Campers & camps
✓  Camper info
!  Camp info            1 to finish
○  Medical info
○  Emergency contacts
   Payment              2 ready
```

- Two levels: the hub link, then the steps under a "Summer {year}" heading. With no upcoming year the steps are not shown.
- Each step shows a status: complete, needs attention (with a count), or not started. The status is the per-registration result of `getRegistrationCompleteness`, combined across this year's registrations. Payment shows how many registrations are ready to pay.
- The first step is renamed from "Overview" to "Campers & camps". The hub is now the overview, and two things called overview would confuse. The URL stays `/registration/overview`.
- Phones: a single "Step 3 of 6 · Camp info" control that opens the same list with the same status marks. Seven items do not fit in a row the way the two campground tabs do.
- The step list is defined once (for example `src/lib/registration-steps.ts`) and used by the side nav, the Save & Continue button and `registration-completeness.ts`. Today it is copied in two files.
- The layout is a server component and Next.js does not re-render layouts on navigation between sibling pages, so save actions must call `revalidatePath("/registration", "layout")` for the marks to update.

### Hub (`/registration`)

- **Summer {year}** (when a year is open): one row per registration with camper, camp, dates, price and a status badge. Reuse `getCheckoutData(year)`, which already computes `incomplete | ready | paid | refunded` and the missing steps.
  - Incomplete: the row lists its missing steps. Each links to that step and opens that camper's card (`/registration/medical-info#camper-{id}`), so a parent does not hunt through every camper's forms.
  - Ready: "Pay" links to checkout.
  - Returning campers with nothing for this year: a line such as "Emma isn't registered for 2027 yet" with a "Register" button.
  - One primary button: "Register campers", or "Continue registration" when drafts exist.
- **Registration closed** (year is `null`): "Registration for next summer isn't open yet." No wizard link.
- **Past summers**: grouped by year, newest first, read-only rows with camper, camp, dates, status and amount paid. Abandoned past-year drafts are not listed (the bookings page hides unpaid expired holds for the same reason).
- A family with no campers and an open year is redirected to `/registration/overview`, so first-time users do not get an extra click.

### Wizard

- The year is stated in the side navigation heading and in each page title.
- With no upcoming year, every wizard route redirects to the hub.
- Overview: campers attending this year show as today. Returning campers with nothing for this year show collapsed (name and a "Register for 2027" button) instead of an empty expanded form. Delete is offered only for campers with no paid or refunded registration in any year.
- Camper Info, Medical Info, Emergency Contacts: only campers with a registration in the upcoming year. Empty state points back to the overview.
- Camp Info: only the upcoming year's registrations.
- Payment success redirects to the hub.

## 4. Phases

### Phase 0 — Safety fixes (small, can merge on its own)

1. `saveRegistrationsForUser`: delete only campers that have no `registered` or `refunded` registration in any year. Keep the rest, even if absent from the payload.
2. Overview: pass a per-camper `hasHistory` flag from the server and hide the delete button when it is set. `getRegistrationsForUser` needs to return it.
3. Camp Info: filter `getRegistrationDetailsForUser` by the upcoming year. In `saveRegistrationDetails`, reject a registration whose `campYear` is not the upcoming year.
4. Remove `getCheckoutRegistrationsForUser` (no callers).

Tests: e2e — a camper with a paid past-year registration has no delete button, and a crafted save that omits them leaves the camper and registration in place. A past-year registration does not appear on Camp Info. Add a `createPastYearPaidFixture` next to `createPastYearDraftFixture` in `e2e/fixtures/registration.ts`.

### Phase 1 — Hub and navigation

1. Route group move and the side navigation described above, without status marks yet. Define the step list once and rename the first step.
2. `getRegistrationHistoryForUser(userId)` in `registration-service.ts`: all non-draft registrations with camp, camp year and price.
3. A pure `groupRegistrationsByYear` helper with unit tests (`bun test src`).
4. Hub page at `src/app/registration/page.tsx`, following the structure of `src/app/campground/bookings/page.tsx`.
5. Links: navbar "Summer Camp" and user menu "My Registrations" go to `/registration`. The home card links to the hub when the family has campers and to the overview when it has none, and its label follows ("View registrations" or "Register campers").
6. Payment success redirects to `/registration`.

Tests: e2e — hub shows this year and past years in the right sections; closed state when no camps are upcoming; a new user is redirected into the wizard.

### Phase 2 — Year-aware wizard

1. One server helper, for example `getRegistrationContext(userId)`, returning the upcoming year and the IDs of campers attending it. Every wizard page uses it, so the rule lives in one place.
2. Redirect wizard routes to the hub when the year is `null`.
3. Filter Camper Info, Medical Info and Emergency Contacts to attending campers, with empty states.
4. Overview: collapsed rows for returning campers; replace the "updated this year" welcome copy with text that works every year.
5. Status marks in the side navigation, with the layout revalidation noted in section 3.
6. Deep links from the hub and the checkout "Missing:" list to a camper's card: give each card an `id`, and expand and scroll to it when the URL hash matches.

Tests: e2e — a returning camper not registered this year gets no form on the later steps and does not block Save & Continue; registering them makes their forms appear with last year's data filled in; a step's mark changes from "needs attention" to complete after its form is saved.

### Phase 3 — "Review for 2027" for returning campers (needs a decision, see below)

Medical info and camper details carry over from year to year, which is the point of the design, but nothing makes a parent look at them again. Following the "confirm what changed" pattern:

- Add `confirmed_for_year` (integer, nullable) to `medical_info`. `validateMedicalInfoStep` treats the step as incomplete until the value equals the registration's year.
- A returning camper's Medical Info card opens with last year's answers shown read-only, and two buttons: "Still correct" (sets the year, one click) and "Edit" (opens the form; saving sets the year).
- The side navigation marks the step "needs attention" until each attending camper is confirmed.

This needs a migration and changes `registration-completeness.ts` and its callers.

## 5. Decisions for the owner

1. **Yearly medical re-confirmation (Phase 3).** Recommended, since the camp relies on this data in an emergency. Without it a 2027 registration can be paid with untouched 2026 medical info.
2. **When registration opens.** Today it opens the moment an admin creates a camp for a future year, and the wizard is closed between the last camp ending and that point. Recommended: keep this for now and show the closed state. An explicit "registration opens on" date would be a separate change.
3. **Past registration detail.** The plan lists past registrations as rows only. A detail page with a receipt can follow if families ask for it.

## 6. Out of scope

- Uploading health documents, and a per-camper profile page outside the wizard.
- Changing the admin year selector. Note that `/admin` opens on the calendar year, so in the fall it shows the summer just finished, while families are registering for the next one.
- Editing or cancelling a paid registration by the family.

## 7. Sources for the portal review

- [iCampPro: account portal](https://www.icamppro.com/online-camp-registration-software-account-portal)
- [Cheley Colorado Camps: forms checklist (CampBrain portal)](https://www.cheley.com/app/uploads/2023/01/Forms-Checklist.pdf)
- [US Sports Camps: customer portal basics](https://www.ussportscamps.com/customer_portal_basics.)
- [Regpack: camp registration software](https://regpacks.com/camp-registration-software/)
- [Camp Discovery: how to register](https://campdiscovery-prod.aad.org/registration)
- [Visa design system: wizard pattern](https://design.visa.com/patterns/wizard/usage/)
- [UXPin: progress tracker design](https://www.uxpin.com/studio/blog/design-progress-trackers/)
- [Lollypop: stepper UI design](https://lollypop.design/blog/2026/february/beyond-the-progress-bar-the-art-of-stepper-ui-design/?p=23517)
