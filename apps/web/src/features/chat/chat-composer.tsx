import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Suggestions, Suggestion } from "@repo/ui/components/ai-elements/suggestion";
import { PromptInput, type PromptInputMessage } from "@/src/components/prompt-input";
import { ActiveSkillBanner } from "./active-skill-banner";
import { QUICK_ACTIONS } from "./quick-action-cards";
import { AppName } from "@/src/components/app-name";

export interface ChatComposerProps {
	input: string;
	setInput: React.Dispatch<React.SetStateAction<string>>;
	placeholder: string;
	isBusy: boolean;
	awaitingChoice: boolean;
	directActionPending: boolean;
	status: "submitted" | "streaming" | "ready" | "error";
	genericError: { message: string; retryable: boolean } | null;
	clearError: () => void;
	regenerate: () => void;
	activeSkillSlug: string | null;
	onSendMessage: (message: { text: string }) => void;
	onPromptSubmit: (message: PromptInputMessage) => void;
	onQuickAction: (action: (typeof QUICK_ACTIONS)[number]) => void;
}

export function ChatComposer({
	input,
	setInput,
	placeholder,
	isBusy,
	awaitingChoice,
	directActionPending,
	status,
	genericError,
	clearError,
	regenerate,
	activeSkillSlug,
	onSendMessage,
	onPromptSubmit,
	onQuickAction,
}: ChatComposerProps) {
	return (
		<div className="mx-auto w-full container-narrow px-4">
			{genericError && (
				<div
					role="alert"
					className="mb-4 flex animate-in fade-in-0 slide-in-from-top-1 items-center justify-between gap-4 bg-destructive/5 px-4 py-3 text-sm duration-300"
				>
					<p className="text-balance">{genericError.message}</p>
					{/* Only where resending can actually work. The signed-out and
					    already-sent cases each name their own next step in the copy,
					    and a button that reruns the same doomed request beside it
					    just reads as the app not knowing what went wrong. */}
					{genericError.retryable && (
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => {
								clearError();
								regenerate();
							}}
						>
							Try again
						</Button>
					)}
				</div>
			)}

			{/* Active skill banner */}
			{activeSkillSlug && (
				<ActiveSkillBanner
					techniqueSlug={activeSkillSlug}
					onDismiss={() => {
						onSendMessage({ text: "Let's wrap up this skill practice." });
					}}
				/>
			)}

			{/* Quick skill suggestions bar when input is empty and no active skill */}
			{!activeSkillSlug && input.length === 0 && !awaitingChoice && !isBusy && (
				<div className="mb-2">
					<Suggestions className="py-0.5">
						<Suggestion
							suggestion="/thought-record"
							onClick={(s) => onSendMessage({ text: s })}
							className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
						>
							/thought-record
						</Suggestion>
						<Suggestion
							suggestion="/grounding"
							onClick={(s) => onSendMessage({ text: s })}
							className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
						>
							/grounding
						</Suggestion>
						<Suggestion
							suggestion="/breathing"
							onClick={(s) => onSendMessage({ text: s })}
							className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
						>
							/breathing
						</Suggestion>
						<Suggestion
							suggestion="/stopp"
							onClick={(s) => onSendMessage({ text: s })}
							className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
						>
							/stopp
						</Suggestion>
						<Suggestion
							suggestion="/tipp"
							onClick={(s) => onSendMessage({ text: s })}
							className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
						>
							/tipp
						</Suggestion>
						<Suggestion
							suggestion="/values"
							onClick={(s) => onSendMessage({ text: s })}
							className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
						>
							/values
						</Suggestion>
						<Suggestion
							suggestion="/checkin"
							onClick={(s) => onSendMessage({ text: s })}
							className="text-xs font-mono h-7 border-border/40 hover:border-border"
						>
							/checkin
						</Suggestion>
						<Suggestion
							suggestion="/insights"
							onClick={(s) => onSendMessage({ text: s })}
							className="text-xs font-mono h-7 border-border/40 hover:border-border"
						>
							/insights
						</Suggestion>
						<Suggestion
							suggestion="/sessions"
							onClick={(s) => onSendMessage({ text: s })}
							className="text-xs font-mono h-7 border-border/40 hover:border-border"
						>
							/sessions
						</Suggestion>
					</Suggestions>
				</div>
			)}

			<PromptInput
				input={input}
				setInput={setInput}
				onSubmit={onPromptSubmit}
				onSelectSkill={(cmd) => onPromptSubmit({ text: cmd, files: [] })}
				placeholder={awaitingChoice ? "Pick an option above to carry on…" : placeholder}
				isBusy={isBusy}
				awaitingChoice={awaitingChoice}
				directActionPending={directActionPending}
				status={status}
				quickActions={QUICK_ACTIONS}
				onQuickAction={onQuickAction}
			/>
			<p className="pt-2 pb-6 text-center text-xs text-muted-foreground">
				<AppName /> can make mistakes. It isn&rsquo;t a substitute for care from a
				qualified professional.
			</p>
		</div>
	);
}
