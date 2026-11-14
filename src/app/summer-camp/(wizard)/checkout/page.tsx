import { getRegistrationContext } from "@/lib/services/registration-context";
import { getCheckoutData } from "./actions";
import { CheckoutClient } from "./checkout-client";

export default async function CheckoutPage() {
  // Same year the overview registers for.
  const { year } = await getRegistrationContext();
  // The wizard layout redirects when no year is open.
  if (year === null) return null;
  const campers = await getCheckoutData(year);

  return <CheckoutClient campers={campers} year={year} />;
}
