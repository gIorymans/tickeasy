import { IS_MOCK_API } from "@/config/api";
import { withMockLatency } from "@/mocks/mock-utils";
import { MOCK_CAPTCHA_TOKEN } from "@/mocks/sign-in.mock";

/**
 * CAPTCHA provider. NFR06 asks for a CAPTCHA only when bot signals are seen, but the provider is
 * not chosen yet (docs/08-uidesign/techstack.md). Until then only mock mode has a challenge.
 */
export const IS_CAPTCHA_AVAILABLE = IS_MOCK_API;

/**
 * Solves the mock challenge, standing in for the provider widget's callback.
 * @returns the token to send with the next sign-in attempt
 */
export function solveMockCaptcha(): Promise<string> {
  return withMockLatency(() => MOCK_CAPTCHA_TOKEN);
}
