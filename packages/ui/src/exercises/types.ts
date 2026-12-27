export type ExerciseSubmissionPayload<TData = Record<string, unknown>> = {
  exerciseSlug: string;
  data: TData;
  summary: string;
  distressDrop?: number;
};

export type ExerciseCardProps<TData = Record<string, unknown>> = {
  exerciseSlug?: string;
  initialData?: TData | null;
  instructions?: string | null;
  readOnly?: boolean;
  threadId?: string | null;
  onComplete?: (payload: ExerciseSubmissionPayload<TData>) => void | Promise<void>;
  className?: string;
};
