/**
 * Module / orders — form state
 * ----------------------------
 * Shared between the checkout action and the form that submits to it. It lives
 * here because a "use server" file may only export async functions.
 */

export interface CheckoutFormState {
  error: string | null;
}

export const initialCheckoutState: CheckoutFormState = { error: null };
