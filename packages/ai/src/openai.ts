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
 * `OPENAI_BASE_URL` is optional. Production sets it to OpenAI's EU
 * data-residency endpoint, `https://eu.api.openai.com/v1` (the
 * docker-compose.prod.yml default, which the privacy page relies on); it can
 * also point at an OpenAI-compatible gateway such as LiteLLM. Unset or empty,
 * calls go to OpenAI's global endpoint. The default is passed explicitly
 * because the provider would otherwise fall back to reading
 * `OPENAI_BASE_URL` itself, and compose sets it to "" when unset — an empty
 * base URL, not OpenAI's.
 *
 * Don't move chat to Azure OpenAI: its default content filter refuses
 * messages disclosing suicidal thoughts, so a person in crisis gets a refusal
 * instead of an answer.
 */
export const openai = createOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
});
