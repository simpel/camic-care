"use client";

import {
	type ReactNode,
	type Dispatch,
	type SetStateAction,
	type KeyboardEvent,
	useMemo,
	useState,
	useEffect,
	useRef,
} from "react";
import { SquareSlash } from "lucide-react";
import {
	PromptInput as BasePromptInput,
	PromptInputBody,
	PromptInputButton,
	PromptInputFooter,
	PromptInputSubmit,
	PromptInputTextarea,
	PromptInputTools,
	type PromptInputMessage,
} from "@repo/ui/components/ai-elements/prompt-input";
import {
	SlashCommandMenu,
	getMatchingCommands,
} from "@/src/features/chat/slash-command-menu";
import type { QUICK_ACTIONS } from "@/src/features/chat/quick-action-cards";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { useStableCallback } from "@/src/features/chat/use-stable-callback";

export interface PromptInputProps {
	value?: string;
	input?: string;
	onChange?: (value: string) => void;
	setInput?: Dispatch<SetStateAction<string>> | ((val: string) => void);
	onSubmit: (message: PromptInputMessage) => void;
	placeholder?: string;
	disabled?: boolean;
	isBusy?: boolean;
	awaitingChoice?: boolean;
	directActionPending?: boolean;
	status?: "submitted" | "streaming" | "ready" | "error";
	onSelectSkill?: (command: string) => void;
	quickActions?: typeof QUICK_ACTIONS;
	onQuickAction?: (action: (typeof QUICK_ACTIONS)[number]) => void;
	className?: string;
	children?: ReactNode;
}

export function PromptInput({
	value,
	input,
	onChange,
	setInput,
	onSubmit,
	placeholder = "Tell me what's on your mind…",
	disabled = false,
	isBusy = false,
	awaitingChoice = false,
	directActionPending = false,
	status,
	onSelectSkill,
	quickActions,
	onQuickAction,
	className,
	children,
}: PromptInputProps) {
	const currentInput = input ?? value ?? "";
	const textareaRef = useRef<HTMLTextAreaElement>(null);
	const containerRef = useRef<HTMLDivElement>(null);

	const isSlashOpen = currentInput.startsWith("/");
	const slashItems = useMemo(() => {
		if (!isSlashOpen) return [];
		return getMatchingCommands(currentInput);
	}, [isSlashOpen, currentInput]);

	const [selectedIndex, setSelectedIndex] = useState(0);

	useEffect(() => {
		setSelectedIndex(0);
	}, [currentInput]);

	// Stable identity so the pointerdown effect below can depend on it
	// honestly instead of omitting it — otherwise the listener re-registers on
	// every keystroke. See `features/chat/use-stable-callback.ts`.
	const handleTextChange = useStableCallback((newVal: string) => {
		setInput?.(newVal);
		onChange?.(newVal);
	});

	function handleSkillSelect(cmd: string) {
		handleTextChange("");
		if (onSelectSkill) {
			onSelectSkill(cmd);
		} else {
			onSubmit({ text: cmd, files: [] });
		}
	}

	function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
		if (!isSlashOpen || slashItems.length === 0) {
			return;
		}

		if (e.key === "ArrowDown") {
			e.preventDefault();
			e.stopPropagation();
			setSelectedIndex((prev) => (prev + 1) % slashItems.length);
			return;
		}

		if (e.key === "ArrowUp") {
			e.preventDefault();
			e.stopPropagation();
			setSelectedIndex((prev) => (prev - 1 + slashItems.length) % slashItems.length);
			return;
		}

		if (e.key === "Enter") {
			e.preventDefault();
			e.stopPropagation();
			const selected = slashItems[selectedIndex];
			if (selected) {
				const cmd = selected.kind === "skill" ? selected.skill.command : selected.utility.command;
				handleSkillSelect(`/${cmd}`);
			}
			return;
		}

		if (e.key === "Tab") {
			e.preventDefault();
			e.stopPropagation();
			const selected = slashItems[selectedIndex];
			if (selected) {
				const cmd = selected.kind === "skill" ? selected.skill.command : selected.utility.command;
				handleTextChange(`/${cmd} `);
			}
			return;
		}

		if (e.key === "Escape") {
			e.preventDefault();
			e.stopPropagation();
			handleTextChange("");
			return;
		}
	}

	useEffect(() => {
		if (!isSlashOpen) return;

		function handlePointerDown(e: PointerEvent) {
			if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
				if (currentInput === "/") {
					handleTextChange("");
				}
			}
		}

		document.addEventListener("pointerdown", handlePointerDown);
		return () => document.removeEventListener("pointerdown", handlePointerDown);
	}, [isSlashOpen, currentInput, handleTextChange]);

	const isLocked = disabled || isBusy || awaitingChoice;
	const isToolsDisabled = isLocked || directActionPending;

	return (
		<div ref={containerRef} className={cn("relative w-full", className)}>
			{isSlashOpen && (
				<SlashCommandMenu
					query={currentInput}
					items={slashItems}
					selectedIndex={selectedIndex}
					onSelectedIndexChange={setSelectedIndex}
					onSelect={handleSkillSelect}
					onClose={() => handleTextChange("")}
				/>
			)}

			<BasePromptInput onSubmit={onSubmit}>
				<PromptInputBody>
					<PromptInputTextarea
						ref={textareaRef}
						value={currentInput}
						onChange={(e) => handleTextChange(e.target.value)}
						onKeyDown={handleKeyDown}
						placeholder={placeholder}
						disabled={isLocked}
					/>
				</PromptInputBody>
				<PromptInputFooter>
					<PromptInputTools>
						<PromptInputButton
							key="slash-skills"
							disabled={isToolsDisabled}
							onClick={() => {
								if (currentInput.startsWith("/")) {
									handleTextChange("");
								} else {
									handleTextChange("/");
									textareaRef.current?.focus();
								}
							}}
							aria-label="Therapy Skills (/)"
							tooltip={{ content: "Therapy skills & commands (/)" }}
						>
							<SquareSlash className="size-4" />
						</PromptInputButton>

						{quickActions && onQuickAction && quickActions.map((action) => (
							<PromptInputButton
								key={action.label}
								disabled={isToolsDisabled}
								onClick={() => onQuickAction(action)}
								aria-label={action.label}
								tooltip={{ content: `${action.label} — ${action.description}` }}
							>
								<action.icon className="size-4" />
							</PromptInputButton>
						))}

						{children}
					</PromptInputTools>
					<PromptInputSubmit
						status={status}
						disabled={isLocked || currentInput.trim().length === 0}
						aria-label="Send message"
					/>
				</PromptInputFooter>
			</BasePromptInput>
		</div>
	);
}

export { BasePromptInput, type PromptInputMessage };
