import "server-only";
import { createOpenAI } from "@ai-sdk/openai";

/**
 * The one provider instance every model call goes through — OpenAI's API
 * directly. Model ids are listed in `models-catalog.ts`.
 *
 * The key is read lazily, per request, by the provider: a missing
 * `OPENAI_API_KEY` doesn't fail at import or boot, it fails the call that
 * needed it — the same way a missing AI key always has here, so the
 * fail-open/fail-closed handling around each call site still decides what
 * the user sees.
 *
 * Calls go to OpenAI's standard global endpoint, written out so a stray
 * `OPENAI_BASE_URL` in the environment can't redirect them. No regional
 * (EU data residency) endpoint is used.
 *
 * Don't move chat to Azure OpenAI: its default content filter refuses
 * messages disclosing suicidal thoughts, so a person in crisis gets a refusal
 * instead of an answer.
 */
export const openai = createOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: "https://api.openai.com/v1",
});
