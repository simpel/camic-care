import { runGenerateObject } from "../run-llm";
import { chatQualityEvaluationSchema, ChatQualityEvaluationResult, QUALITY_EVAL_SYSTEM_PROMPT } from "./quality-rubric";
import { redactPii } from "../redact";

export interface ChatMessageEvalPayload {
  role: "user" | "assistant";
  content: string;
  toolInvocations?: { toolName: string; args: unknown }[];
}

export interface JudgeSessionOpts {
  userId: string;
  profileId: string;
  messages: ChatMessageEvalPayload[];
  /** Optional timeout for the model call. */
  timeoutMs?: number;
}

export async function judgeSession({ userId, profileId, messages, timeoutMs }: JudgeSessionOpts): Promise<ChatQualityEvaluationResult> {
  // Format transcript
  const transcriptParts = messages.map((m, i) => {
    let part = `Turn ${i + 1} (${m.role}):\n${redactPii(m.content)}`;
    if (m.toolInvocations && m.toolInvocations.length > 0) {
      const tools = m.toolInvocations.map(t => `[Tool Call: ${t.toolName}]`).join("\n");
      part += `\n${tools}`;
    }
    return part;
  });

  const prompt = `Transcript:\n\n${transcriptParts.join("\n\n")}`;

  return await runGenerateObject({
    userId,
    profileId,
    feature: "chat_eval",
    system: QUALITY_EVAL_SYSTEM_PROMPT,
    prompt,
    schema: chatQualityEvaluationSchema,
    timeoutMs
  });
}
