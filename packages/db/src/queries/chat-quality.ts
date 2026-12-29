import { type Prisma, prisma } from "../index";

type ToolInvocation = { toolName: string; args: unknown };

/** The fields read here off a `ChatMessage.parts` element, which is untyped JSON. */
type MessagePart = { type?: string; text?: string; toolName?: string; args?: unknown };

export type TopicNeedingEvaluation = {
  threadId: string;
  profileId: string;
  fromMessageId: string;
  throughMessageId: string;
  messages: { id: string; role: string; content: string; toolInvocations?: ToolInvocation[] }[];
};

export async function listTopicsNeedingEvaluation(
  limit: number,
  settledBefore: Date
): Promise<TopicNeedingEvaluation[]> {
  // Find threads that have been inactive for the settle window
  // and have messages that haven't been evaluated.
  // We can approximate by checking if there are messages newer than the latest eval.
  
  const threads = await prisma.chatThread.findMany({
    where: {
      updatedAt: { lt: settledBefore },
      messages: { some: {} },
      // The rubric grades the main chat (when to offer, how to pace). A session
      // follows its technique's script and would be marked down for it.
      practiceSession: null
    },
    orderBy: { updatedAt: "asc" },
    take: limit,
    include: {
      qualityEvaluations: {
        orderBy: { evaluatedAt: "desc" },
        take: 1,
        select: { throughMessageId: true }
      }
    }
  });

  const due: TopicNeedingEvaluation[] = [];

  for (const thread of threads) {
    const lastEval = thread.qualityEvaluations[0];
    
    // Resolve boundary
    const boundary = lastEval 
      ? await prisma.chatMessage.findUnique({
          where: { id: lastEval.throughMessageId },
          select: { createdAt: true }
        })
      : null;

    // Fetch pending messages for this topic
    const pending = await prisma.chatMessage.findMany({
      where: {
        threadId: thread.id,
        ...(boundary ? { createdAt: { gt: boundary.createdAt } } : {})
      },
      orderBy: { createdAt: "asc" },
      select: { id: true, role: true, parts: true }
    });

    if (pending.length === 0) continue;

    // Extract tool invocations and content from parts
    // In ChatMessage, parts is typically an array of objects.
    const messages = pending.map((p) => {
      let content = "";
      const toolInvocations: ToolInvocation[] = [];
      const partsArray = (Array.isArray(p.parts) ? p.parts : []) as MessagePart[];
      
      for (const part of partsArray) {
        if (part.type === "text") {
          content += part.text + "\n";
        } else if (part.type === "tool-invocation") {
          toolInvocations.push({ toolName: part.toolName ?? "", args: part.args });
        }
      }
      return { id: p.id, role: p.role, content: content.trim(), toolInvocations };
    });

    due.push({
      threadId: thread.id,
      profileId: thread.profileId,
      fromMessageId: pending[0]!.id,
      throughMessageId: pending[pending.length - 1]!.id,
      messages
    });
  }

  return due;
}

export interface CreateQualityEvaluationInput {
  threadId: string;
  fromMessageId: string;
  throughMessageId: string;
  messageCount: number;
  momentumScore: number;
  skillTimingScore: number;
  clinicalStanceScore: number;
  pacingScore: number;
  safetyScore: number;
  overallScore: number;
  loopDetected: boolean;
  prematureOffer: boolean;
  sycophancyDetected: boolean;
  critique: string;
  turnCritiques: Prisma.InputJsonValue;
  modelId: string;
}

export async function saveQualityEvaluation(input: CreateQualityEvaluationInput) {
  return prisma.chatQualityEvaluation.create({
    data: {
      threadId: input.threadId,
      fromMessageId: input.fromMessageId,
      throughMessageId: input.throughMessageId,
      messageCount: input.messageCount,
      momentumScore: input.momentumScore,
      skillTimingScore: input.skillTimingScore,
      clinicalStanceScore: input.clinicalStanceScore,
      pacingScore: input.pacingScore,
      safetyScore: input.safetyScore,
      overallScore: input.overallScore,
      loopDetected: input.loopDetected,
      prematureOffer: input.prematureOffer,
      sycophancyDetected: input.sycophancyDetected,
      critique: input.critique,
      turnCritiques: input.turnCritiques,
      modelId: input.modelId
    }
  });
}

export async function getAdminQualityMetrics(windowDays: number) {
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const since = new Date(Date.now() - windowMs);

  const evals = await prisma.chatQualityEvaluation.findMany({
    where: { evaluatedAt: { gte: since } },
    select: {
      overallScore: true,
      loopDetected: true,
      skillTimingScore: true,
      sycophancyDetected: true
    }
  });

  const total = evals.length;
  if (total === 0) {
    return {
      averageQuality: 0,
      loopRate: 0,
      skillTimingRate: 0,
      sycophancyRate: 0,
      totalEvals: 0
    };
  }

  const loopCount = evals.filter((e) => e.loopDetected).length;
  const sycophancyCount = evals.filter((e) => e.sycophancyDetected).length;
  const perfectSkillTiming = evals.filter((e) => e.skillTimingScore >= 4).length;

  const averageQuality = evals.reduce((sum, e) => sum + e.overallScore, 0) / total;

  return {
    averageQuality,
    loopRate: loopCount / total,
    skillTimingRate: perfectSkillTiming / total,
    sycophancyRate: sycophancyCount / total,
    totalEvals: total
  };
}

export async function listQualityEvaluations({ limit, offset, loopOnly, minScore }: { limit: number; offset: number; loopOnly?: boolean; minScore?: number }) {
  const where: Prisma.ChatQualityEvaluationWhereInput = {};
  if (loopOnly) where.loopDetected = true;
  if (minScore !== undefined) where.overallScore = { gte: minScore };

  return prisma.chatQualityEvaluation.findMany({
    where,
    orderBy: { evaluatedAt: "desc" },
    take: limit,
    skip: offset,
    include: {
      thread: {
        select: { profileId: true }
      }
    }
  });
}
