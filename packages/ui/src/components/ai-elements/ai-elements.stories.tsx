import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ReactFlowProvider } from "@xyflow/react";
import type {
	Experimental_TranscriptionResult as TranscriptionResult,
	Tool as AiTool,
	UIMessage,
} from "ai";
import {
	ArrowLeftIcon,
	ArrowRightIcon,
	DownloadIcon,
	ListIcon,
	MicIcon,
	PaperclipIcon,
	RefreshCwIcon,
} from "lucide-react";
import { useState } from "react";

import { Agent as AgentPrimitive, AgentContent, AgentHeader, AgentInstructions, AgentOutput, AgentTool, AgentTools } from "./agent";
import {
	Artifact as ArtifactPrimitive,
	ArtifactAction,
	ArtifactActions,
	ArtifactClose,
	ArtifactContent,
	ArtifactDescription,
	ArtifactHeader,
	ArtifactTitle,
} from "./artifact";
import {
	Attachment as AttachmentPrimitive,
	Attachments as AttachmentsPrimitive,
	AttachmentInfo,
	AttachmentPreview,
	AttachmentRemove,
	type AttachmentData,
} from "./attachments";
import {
	AudioPlayer as AudioPlayerPrimitive,
	AudioPlayerControlBar,
	AudioPlayerDurationDisplay,
	AudioPlayerElement,
	AudioPlayerMuteButton,
	AudioPlayerPlayButton,
	AudioPlayerSeekBackwardButton,
	AudioPlayerSeekForwardButton,
	AudioPlayerTimeDisplay,
	AudioPlayerTimeRange,
	AudioPlayerVolumeRange,
} from "./audio-player";
import { Canvas as CanvasPrimitive } from "./canvas";
import {
	ChainOfThought as ChainOfThoughtPrimitive,
	ChainOfThoughtContent,
	ChainOfThoughtHeader,
	ChainOfThoughtSearchResult,
	ChainOfThoughtSearchResults,
	ChainOfThoughtStep,
} from "./chain-of-thought";
import { Checkpoint as CheckpointPrimitive, CheckpointIcon, CheckpointTrigger } from "./checkpoint";
import {
	CodeBlock as CodeBlockPrimitive,
	CodeBlockActions,
	CodeBlockCopyButton,
	CodeBlockFilename,
	CodeBlockHeader,
	CodeBlockTitle,
} from "./code-block";
import {
	Commit as CommitPrimitive,
	CommitActions,
	CommitAuthor,
	CommitAuthorAvatar,
	CommitCopyButton,
	CommitContent,
	CommitFile,
	CommitFileAdditions,
	CommitFileChanges,
	CommitFileDeletions,
	CommitFileIcon,
	CommitFileInfo,
	CommitFilePath,
	CommitFiles,
	CommitFileStatus,
	CommitHash,
	CommitHeader,
	CommitInfo,
	CommitMessage,
	CommitMetadata,
	CommitSeparator,
	CommitTimestamp,
} from "./commit";
import {
	Confirmation as ConfirmationPrimitive,
	ConfirmationAccepted,
	ConfirmationAction,
	ConfirmationActions,
	ConfirmationRejected,
	ConfirmationRequest,
	ConfirmationTitle,
} from "./confirmation";
import { Connection as ConnectionPrimitive } from "./connection";
import {
	Context as ContextPrimitive,
	ContextCacheUsage,
	ContextContent,
	ContextContentBody,
	ContextContentFooter,
	ContextContentHeader,
	ContextInputUsage,
	ContextOutputUsage,
	ContextReasoningUsage,
	ContextTrigger,
} from "./context";
import { Controls as ControlsPrimitive } from "./controls";
import {
	Conversation as ConversationPrimitive,
	ConversationContent,
	ConversationScrollButton,
} from "./conversation";
import { Edge as EdgePrimitive } from "./edge";
import {
	EnvironmentVariable,
	EnvironmentVariableCopyButton,
	EnvironmentVariableGroup,
	EnvironmentVariableName,
	EnvironmentVariableRequired,
	EnvironmentVariables as EnvironmentVariablesPrimitive,
	EnvironmentVariablesContent,
	EnvironmentVariablesHeader,
	EnvironmentVariablesTitle,
	EnvironmentVariablesToggle,
	EnvironmentVariableValue,
} from "./environment-variables";
import {
	FileTree as FileTreePrimitive,
	FileTreeFile,
	FileTreeFolder,
} from "./file-tree";
import { Image as ImagePrimitive } from "./image";
import {
	InlineCitation as InlineCitationPrimitive,
	InlineCitationCard,
	InlineCitationCardBody,
	InlineCitationCardTrigger,
	InlineCitationCarousel,
	InlineCitationCarouselContent,
	InlineCitationCarouselHeader,
	InlineCitationCarouselIndex,
	InlineCitationCarouselItem,
	InlineCitationCarouselNext,
	InlineCitationCarouselPrev,
	InlineCitationQuote,
	InlineCitationSource,
	InlineCitationText,
} from "./inline-citation";
import { JSXPreview as JSXPreviewPrimitive, JSXPreviewContent, JSXPreviewError } from "./jsx-preview";
import {
	Message as MessagePrimitive,
	MessageAction,
	MessageActions,
	MessageContent,
	MessageResponse,
} from "./message";
import {
	MicSelector as MicSelectorPrimitive,
	MicSelectorContent,
	MicSelectorEmpty,
	MicSelectorInput,
	MicSelectorItem,
	MicSelectorLabel,
	MicSelectorList,
	MicSelectorTrigger,
	MicSelectorValue,
} from "./mic-selector";
import {
	ModelSelector as ModelSelectorPrimitive,
	ModelSelectorContent,
	ModelSelectorEmpty,
	ModelSelectorGroup,
	ModelSelectorInput,
	ModelSelectorItem,
	ModelSelectorList,
	ModelSelectorName,
	ModelSelectorSeparator,
	ModelSelectorShortcut,
	ModelSelectorTrigger,
} from "./model-selector";
import {
	Node as NodePrimitive,
	NodeContent,
	NodeDescription,
	NodeHeader,
	NodeTitle,
} from "./node";
import {
	OpenIn as OpenInPrimitive,
	OpenInChatGPT,
	OpenInClaude,
	OpenInContent,
	OpenInLabel,
	OpenInSeparator,
	OpenInT3,
	OpenInTrigger,
} from "./open-in-chat";
import {
	PackageInfo as PackageInfoPrimitive,
	PackageInfoChangeType,
	PackageInfoContent,
	PackageInfoDependencies,
	PackageInfoDependency,
	PackageInfoDescription,
	PackageInfoHeader,
	PackageInfoName,
	PackageInfoVersion,
} from "./package-info";
import { Panel as PanelPrimitive } from "./panel";
import { Persona as PersonaPrimitive, type PersonaState } from "./persona";
import {
	Plan as PlanPrimitive,
	PlanAction,
	PlanContent,
	PlanDescription,
	PlanHeader,
	PlanTitle,
	PlanTrigger,
} from "./plan";
import {
	PromptInput as PromptInputPrimitive,
	PromptInputBody,
	PromptInputButton,
	PromptInputFooter,
	PromptInputSubmit,
	PromptInputTextarea,
	PromptInputTools,
} from "./prompt-input";
import {
	Queue as QueuePrimitive,
	QueueItem,
	QueueItemContent,
	QueueItemDescription,
	QueueItemIndicator,
	QueueList,
	QueueSection,
	QueueSectionContent,
	QueueSectionLabel,
	QueueSectionTrigger,
} from "./queue";
import { Reasoning as ReasoningPrimitive, ReasoningContent, ReasoningTrigger } from "./reasoning";
import {
	Sandbox as SandboxPrimitive,
	SandboxContent,
	SandboxHeader,
	SandboxTabContent,
	SandboxTabs,
	SandboxTabsBar,
	SandboxTabsList,
	SandboxTabsTrigger,
} from "./sandbox";
import { SchemaDisplay as SchemaDisplayPrimitive } from "./schema-display";
import { Shimmer as AiShimmer } from "./shimmer";
import {
	Snippet as SnippetPrimitive,
	SnippetAddon,
	SnippetCopyButton,
	SnippetInput,
	SnippetText,
} from "./snippet";
import { Source as SourcePrimitive, Sources as SourcesPrimitive, SourcesContent, SourcesTrigger } from "./sources";
import { SpeechInput as SpeechInputPrimitive } from "./speech-input";
import {
	StackTrace as StackTracePrimitive,
	StackTraceActions,
	StackTraceContent,
	StackTraceCopyButton,
	StackTraceError,
	StackTraceErrorMessage,
	StackTraceErrorType,
	StackTraceExpandButton,
	StackTraceFrames,
	StackTraceHeader,
} from "./stack-trace";
import { Suggestion as SuggestionPrimitive, Suggestions as SuggestionsPrimitive } from "./suggestion";
import { Task as TaskPrimitive, TaskContent, TaskItem, TaskItemFile, TaskTrigger } from "./task";
import { Terminal as TerminalPrimitive } from "./terminal";
import {
	Test,
	TestError,
	TestErrorMessage,
	TestErrorStack,
	TestResults as TestResultsPrimitive,
	TestResultsContent,
	TestSuite,
	TestSuiteContent,
	TestSuiteName,
	TestSuiteStats,
} from "./test-results";
import { Tool as ToolPrimitive, ToolContent, ToolHeader, ToolInput, ToolOutput } from "./tool";
import { Toolbar as ToolbarPrimitive } from "./toolbar";
import { Transcription as TranscriptionPrimitive, TranscriptionSegment } from "./transcription";
import {
	VoiceSelector as VoiceSelectorPrimitive,
	VoiceSelectorAccent,
	VoiceSelectorAttributes,
	VoiceSelectorBullet,
	VoiceSelectorContent,
	VoiceSelectorEmpty,
	VoiceSelectorGender,
	VoiceSelectorGroup,
	VoiceSelectorInput,
	VoiceSelectorItem,
	VoiceSelectorList,
	VoiceSelectorName,
	VoiceSelectorPreview,
	VoiceSelectorTrigger,
} from "./voice-selector";
import {
	WebPreview as WebPreviewPrimitive,
	WebPreviewBody,
	WebPreviewConsole,
	WebPreviewNavigation,
	WebPreviewNavigationButton,
	WebPreviewUrl,
} from "./web-preview";

const meta = {
	title: "AI Elements",
	tags: ["autodocs"],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

// A tiny 8x8 gray placeholder PNG — avoids any real network image fetch.
const placeholderImageBase64 =
	"iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAFklEQVR4AWP4z8DwHwAF/wJ+bF7NBAAAAABJRU5ErkJggg==";
const placeholderImageDataUri = `data:image/png;base64,${placeholderImageBase64}`;

// A minimal silent WAV data URI — avoids fetching a real audio file.
const silentAudioDataUri =
	"data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

const demoMessages: UIMessage[] = [
	{ id: "1", parts: [{ text: "I've been having trouble sleeping this week.", type: "text" }], role: "user" },
	{
		id: "2",
		parts: [{ text: "That sounds tough. Want to walk through what your evenings have looked like?", type: "text" }],
		role: "assistant",
	},
];

const demoFlowNodes = [
	{ data: { label: "Start" }, id: "1", position: { x: 0, y: 0 } },
	{ data: { label: "Respond" }, id: "2", position: { x: 220, y: 120 } },
];
const demoFlowEdges = [{ id: "e1-2", source: "1", target: "2" }];

export const Agent: Story = {
	render: () => {
		const weatherTool = {
			description: "Get the current weather for a city",
			inputSchema: {
				properties: { city: { type: "string" } },
				required: ["city"],
				type: "object",
			},
		} as unknown as AiTool;

		return (
			<AgentPrimitive className="w-96">
				<AgentHeader model="gpt-4o" name="Weather Assistant" />
				<AgentContent>
					<AgentInstructions>
						Answer questions about the weather using the available tool. Keep responses concise and
						friendly.
					</AgentInstructions>
					<AgentTools defaultValue={["get_weather"]}>
						<AgentTool tool={weatherTool} value="get_weather" />
					</AgentTools>
					<AgentOutput schema={"interface WeatherOutput {\n  temperatureC: number;\n  condition: string;\n}"} />
				</AgentContent>
			</AgentPrimitive>
		);
	},
};

export const Artifact: Story = {
	render: () => (
		<ArtifactPrimitive className="w-[28rem]">
			<ArtifactHeader>
				<div>
					<ArtifactTitle>weekly-summary.md</ArtifactTitle>
					<ArtifactDescription>Generated summary of this week's sessions</ArtifactDescription>
				</div>
				<ArtifactActions>
					<ArtifactAction icon={DownloadIcon} tooltip="Download" />
					<ArtifactClose />
				</ArtifactActions>
			</ArtifactHeader>
			<ArtifactContent>
				<CodeBlockPrimitive
					code={"# Weekly Summary\n\n- 3 check-ins logged\n- Mood trending upward"}
					language="markdown"
				/>
			</ArtifactContent>
		</ArtifactPrimitive>
	),
};

export const Attachments: Story = {
	render: () => {
		const image: AttachmentData = {
			filename: "mood-chart.png",
			id: "1",
			mediaType: "image/png",
			type: "file",
			url: placeholderImageDataUri,
		};
		const file: AttachmentData = {
			filename: "session-notes.pdf",
			id: "2",
			mediaType: "application/pdf",
			type: "file",
			url: "#",
		};

		return (
			<AttachmentsPrimitive variant="list">
				<AttachmentPrimitive data={image} onRemove={() => {}}>
					<AttachmentPreview />
					<AttachmentInfo showMediaType />
					<AttachmentRemove />
				</AttachmentPrimitive>
				<AttachmentPrimitive data={file} onRemove={() => {}}>
					<AttachmentPreview />
					<AttachmentInfo showMediaType />
					<AttachmentRemove />
				</AttachmentPrimitive>
			</AttachmentsPrimitive>
		);
	},
};

export const AudioPlayer: Story = {
	render: () => (
		<AudioPlayerPrimitive className="w-80 rounded-lg border p-2">
			<AudioPlayerElement src={silentAudioDataUri} />
			<AudioPlayerControlBar>
				<AudioPlayerPlayButton />
				<AudioPlayerSeekBackwardButton />
				<AudioPlayerSeekForwardButton />
				<AudioPlayerTimeDisplay />
				<AudioPlayerTimeRange />
				<AudioPlayerDurationDisplay />
				<AudioPlayerMuteButton />
				<AudioPlayerVolumeRange />
			</AudioPlayerControlBar>
		</AudioPlayerPrimitive>
	),
};

export const Canvas: Story = {
	render: () => (
		<ReactFlowProvider>
			<div className="h-80 w-full rounded-lg border">
				<CanvasPrimitive edges={demoFlowEdges} nodes={demoFlowNodes}>
					<ControlsPrimitive />
					<PanelPrimitive position="top-left">
						<span className="px-2 py-1 text-muted-foreground text-xs">Flow canvas</span>
					</PanelPrimitive>
				</CanvasPrimitive>
			</div>
		</ReactFlowProvider>
	),
};

export const ChainOfThought: Story = {
	render: () => (
		<ChainOfThoughtPrimitive className="w-96" defaultOpen>
			<ChainOfThoughtHeader />
			<ChainOfThoughtContent>
				<ChainOfThoughtStep label="Reviewed recent check-ins" status="complete" />
				<ChainOfThoughtStep description="Found 2 relevant entries" label="Searched session history" status="complete">
					<ChainOfThoughtSearchResults>
						<ChainOfThoughtSearchResult>2024-03-10 check-in</ChainOfThoughtSearchResult>
						<ChainOfThoughtSearchResult>2024-03-17 check-in</ChainOfThoughtSearchResult>
					</ChainOfThoughtSearchResults>
				</ChainOfThoughtStep>
				<ChainOfThoughtStep label="Drafting response" status="active" />
			</ChainOfThoughtContent>
		</ChainOfThoughtPrimitive>
	),
};

export const Checkpoint: Story = {
	render: () => (
		<CheckpointPrimitive>
			<CheckpointIcon />
			<CheckpointTrigger tooltip="Restore this checkpoint">v3 — Added sleep tracking</CheckpointTrigger>
		</CheckpointPrimitive>
	),
};

export const CodeBlock: Story = {
	render: () => (
		<CodeBlockPrimitive
			code={"export function greet(name: string) {\n  return `Hello, ${name}!`;\n}"}
			language="typescript"
		>
			<CodeBlockHeader>
				<CodeBlockTitle>
					<CodeBlockFilename>greet.ts</CodeBlockFilename>
				</CodeBlockTitle>
				<CodeBlockActions>
					<CodeBlockCopyButton />
				</CodeBlockActions>
			</CodeBlockHeader>
		</CodeBlockPrimitive>
	),
};

export const Commit: Story = {
	render: () => (
		<CommitPrimitive className="w-[28rem]" defaultOpen>
			<CommitHeader>
				<CommitAuthor>
					<CommitAuthorAvatar initials="JS" />
					<CommitInfo>
						<CommitMessage>Fix session timeout on mobile Safari</CommitMessage>
						<CommitMetadata>
							<CommitHash>a1b2c3d</CommitHash>
							<CommitSeparator />
							<CommitTimestamp date={new Date(Date.now() - 86_400_000)} />
						</CommitMetadata>
					</CommitInfo>
				</CommitAuthor>
				<CommitActions>
					<CommitCopyButton hash="a1b2c3d4e5f6" />
				</CommitActions>
			</CommitHeader>
			<CommitContent>
				<CommitFiles>
					<CommitFile>
						<CommitFileInfo>
							<CommitFileStatus status="modified" />
							<CommitFileIcon />
							<CommitFilePath>apps/web/lib/session.ts</CommitFilePath>
						</CommitFileInfo>
						<CommitFileChanges>
							<CommitFileAdditions count={12} />
							<CommitFileDeletions count={4} />
						</CommitFileChanges>
					</CommitFile>
				</CommitFiles>
			</CommitContent>
		</CommitPrimitive>
	),
};

export const Confirmation: Story = {
	render: () => {
		const [decision, setDecision] = useState<{ approved: boolean } | undefined>(undefined);
		const state = decision ? "approval-responded" : "approval-requested";
		const approval = decision ? { approved: decision.approved, id: "1" } : { id: "1" };

		return (
			<ConfirmationPrimitive approval={approval} className="w-96" state={state}>
				<ConfirmationTitle>Send this message to the client?</ConfirmationTitle>
				<ConfirmationRequest>
					<ConfirmationActions>
						<ConfirmationAction onClick={() => setDecision({ approved: false })} variant="outline">
							Deny
						</ConfirmationAction>
						<ConfirmationAction onClick={() => setDecision({ approved: true })}>Approve</ConfirmationAction>
					</ConfirmationActions>
				</ConfirmationRequest>
				<ConfirmationAccepted>
					<p className="text-muted-foreground text-sm">Approved — sending now.</p>
				</ConfirmationAccepted>
				<ConfirmationRejected>
					<p className="text-muted-foreground text-sm">Denied.</p>
				</ConfirmationRejected>
			</ConfirmationPrimitive>
		);
	},
};

export const Connection: Story = {
	render: () => (
		<ReactFlowProvider>
			<div className="h-56 w-full rounded-lg border">
				<CanvasPrimitive connectionLineComponent={ConnectionPrimitive} edges={[]} nodes={demoFlowNodes} />
			</div>
			<p className="mt-2 text-muted-foreground text-xs">
				Drag from a node handle to preview the animated connection line.
			</p>
		</ReactFlowProvider>
	),
};

export const Context: Story = {
	render: () => (
		<ContextPrimitive
			maxTokens={128_000}
			modelId="anthropic/claude-sonnet-4.5"
			usage={{
				inputTokenDetails: { cacheReadTokens: 0, cacheWriteTokens: 0, noCacheTokens: 3400 },
				inputTokens: 3400,
				outputTokenDetails: { reasoningTokens: 0, textTokens: 820 },
				outputTokens: 820,
				totalTokens: 4220,
			}}
			usedTokens={4220}
		>
			<ContextTrigger />
			<ContextContent>
				<ContextContentHeader />
				<ContextContentBody>
					<ContextInputUsage />
					<ContextOutputUsage />
					<ContextReasoningUsage />
					<ContextCacheUsage />
				</ContextContentBody>
				<ContextContentFooter />
			</ContextContent>
		</ContextPrimitive>
	),
};

export const Controls: Story = {
	render: () => (
		<ReactFlowProvider>
			<div className="h-56 w-full rounded-lg border">
				<CanvasPrimitive edges={demoFlowEdges} nodes={demoFlowNodes}>
					<ControlsPrimitive />
				</CanvasPrimitive>
			</div>
		</ReactFlowProvider>
	),
};

export const Conversation: Story = {
	render: () => (
		<ConversationPrimitive className="h-80 w-96 rounded-lg border">
			<ConversationContent>
				{demoMessages.map((message) => (
					<MessagePrimitive from={message.role} key={message.id}>
						<MessageContent>
							{message.parts.map((part, index) =>
								part.type === "text" ? <MessageResponse key={index}>{part.text}</MessageResponse> : null
							)}
						</MessageContent>
					</MessagePrimitive>
				))}
			</ConversationContent>
			<ConversationScrollButton />
		</ConversationPrimitive>
	),
};

export const Edge: Story = {
	render: () => (
		<ReactFlowProvider>
			<div className="h-64 w-full rounded-lg border">
				<CanvasPrimitive
					edges={[{ id: "e1", source: "1", target: "2", type: "animated" }]}
					edgeTypes={{ animated: EdgePrimitive.Animated, temporary: EdgePrimitive.Temporary }}
					nodes={demoFlowNodes}
				/>
			</div>
		</ReactFlowProvider>
	),
};

export const EnvironmentVariables: Story = {
	render: () => (
		<EnvironmentVariablesPrimitive className="w-96" defaultShowValues={false}>
			<EnvironmentVariablesHeader>
				<EnvironmentVariablesTitle />
				<EnvironmentVariablesToggle />
			</EnvironmentVariablesHeader>
			<EnvironmentVariablesContent>
				<EnvironmentVariable name="OPENAI_API_KEY" value="sk-demo-1234567890">
					<EnvironmentVariableGroup>
						<EnvironmentVariableName />
						<EnvironmentVariableRequired />
					</EnvironmentVariableGroup>
					<EnvironmentVariableGroup>
						<EnvironmentVariableValue />
						<EnvironmentVariableCopyButton />
					</EnvironmentVariableGroup>
				</EnvironmentVariable>
				<EnvironmentVariable name="DATABASE_URL" value="postgres://demo" />
			</EnvironmentVariablesContent>
		</EnvironmentVariablesPrimitive>
	),
};

export const FileTree: Story = {
	render: () => {
		const [selected, setSelected] = useState("src/index.ts");

		return (
			<FileTreePrimitive
				className="w-72"
				defaultExpanded={new Set(["src"])}
				onSelect={setSelected}
				selectedPath={selected}
			>
				<FileTreeFolder name="src" path="src">
					<FileTreeFile name="index.ts" path="src/index.ts" />
					<FileTreeFile name="utils.ts" path="src/utils.ts" />
				</FileTreeFolder>
				<FileTreeFile name="package.json" path="package.json" />
			</FileTreePrimitive>
		);
	},
};

export const Image: Story = {
	render: () => (
		<div className="w-64">
			<ImagePrimitive
				alt="A generated illustration of a calm lake at sunrise"
				base64={placeholderImageBase64}
				mediaType="image/png"
				uint8Array={new Uint8Array()}
			/>
		</div>
	),
};

export const InlineCitation: Story = {
	render: () => (
		<p className="max-w-md text-sm leading-relaxed">
			Cognitive behavioral therapy is effective for treating anxiety disorders
			<InlineCitationPrimitive>
				<InlineCitationText> in most adult populations</InlineCitationText>
				<InlineCitationCard defaultOpen>
					<InlineCitationCardTrigger
						sources={[
							"https://pubmed.ncbi.nlm.nih.gov/12345",
							"https://pubmed.ncbi.nlm.nih.gov/67890",
						]}
					/>
					<InlineCitationCardBody>
						<InlineCitationCarousel>
							<InlineCitationCarouselHeader>
								<InlineCitationCarouselIndex />
								<div className="flex gap-1">
									<InlineCitationCarouselPrev />
									<InlineCitationCarouselNext />
								</div>
							</InlineCitationCarouselHeader>
							<InlineCitationCarouselContent>
								<InlineCitationCarouselItem>
									<InlineCitationSource
										description="A meta-analysis of 45 RCTs on CBT efficacy."
										title="CBT for Anxiety: A Meta-Analysis"
										url="https://pubmed.ncbi.nlm.nih.gov/12345"
									/>
									<InlineCitationQuote>
										"CBT produced moderate-to-large effect sizes across anxiety disorders."
									</InlineCitationQuote>
								</InlineCitationCarouselItem>
								<InlineCitationCarouselItem>
									<InlineCitationSource
										description="Longitudinal follow-up study."
										title="Long-term Outcomes of CBT"
										url="https://pubmed.ncbi.nlm.nih.gov/67890"
									/>
								</InlineCitationCarouselItem>
							</InlineCitationCarouselContent>
						</InlineCitationCarousel>
					</InlineCitationCardBody>
				</InlineCitationCard>
			</InlineCitationPrimitive>
			.
		</p>
	),
};

export const JSXPreview: Story = {
	render: () => (
		<JSXPreviewPrimitive
			className="rounded-lg border p-4"
			jsx={
				'<div><p>Generated summary</p><p>You mentioned feeling anxious three times this week.</p></div>'
			}
		>
			<JSXPreviewContent />
			<JSXPreviewError />
		</JSXPreviewPrimitive>
	),
};

export const Message: Story = {
	render: () => (
		<div className="flex w-96 flex-col gap-6">
			<MessagePrimitive from="user">
				<MessageContent>What's a good grounding technique for anxiety?</MessageContent>
			</MessagePrimitive>
			<MessagePrimitive from="assistant">
				<MessageContent>
					<MessageResponse>
						Try the 5-4-3-2-1 technique: name 5 things you can see, 4 you can touch, 3 you can hear, 2
						you can smell, and 1 you can taste.
					</MessageResponse>
				</MessageContent>
				<MessageActions>
					<MessageAction label="Copy response" tooltip="Copy">
						<PaperclipIcon className="size-3.5" />
					</MessageAction>
					<MessageAction label="Regenerate" tooltip="Regenerate">
						<RefreshCwIcon className="size-3.5" />
					</MessageAction>
				</MessageActions>
			</MessagePrimitive>
		</div>
	),
};

export const MicSelector: Story = {
	render: () => (
		<MicSelectorPrimitive defaultOpen>
			<MicSelectorTrigger>
				<MicSelectorValue />
			</MicSelectorTrigger>
			<MicSelectorContent>
				<MicSelectorInput />
				<MicSelectorList>
					{(devices) => (
						<>
							<MicSelectorEmpty />
							{devices.map((device) => (
								<MicSelectorItem key={device.deviceId} value={device.deviceId}>
									<MicSelectorLabel device={device} />
								</MicSelectorItem>
							))}
						</>
					)}
				</MicSelectorList>
			</MicSelectorContent>
		</MicSelectorPrimitive>
	),
};

export const ModelSelector: Story = {
	render: () => (
		<ModelSelectorPrimitive defaultOpen>
			<ModelSelectorTrigger render={<Button variant="outline" />}>Select a model</ModelSelectorTrigger>
			<ModelSelectorContent>
				<ModelSelectorInput />
				<ModelSelectorList>
					<ModelSelectorEmpty>No models found.</ModelSelectorEmpty>
					<ModelSelectorGroup heading="Anthropic">
						<ModelSelectorItem value="claude-sonnet">
							<ModelSelectorName>Claude Sonnet</ModelSelectorName>
							<ModelSelectorShortcut>⌘1</ModelSelectorShortcut>
						</ModelSelectorItem>
					</ModelSelectorGroup>
					<ModelSelectorSeparator />
					<ModelSelectorGroup heading="OpenAI">
						<ModelSelectorItem value="gpt-5">
							<ModelSelectorName>GPT-5</ModelSelectorName>
						</ModelSelectorItem>
					</ModelSelectorGroup>
				</ModelSelectorList>
			</ModelSelectorContent>
		</ModelSelectorPrimitive>
	),
};

export const Node: Story = {
	render: () => (
		<ReactFlowProvider>
			<div className="relative h-40 w-72 rounded-md border bg-muted/30 p-8">
				<NodePrimitive handles={{ source: true, target: true }}>
					<NodeHeader>
						<NodeTitle>Fetch weather</NodeTitle>
						<NodeDescription>HTTP request node</NodeDescription>
					</NodeHeader>
					<NodeContent>
						<p className="text-muted-foreground text-xs">GET https://api.weather.example/v1/current</p>
					</NodeContent>
				</NodePrimitive>
			</div>
		</ReactFlowProvider>
	),
};

export const OpenIn: Story = {
	render: () => (
		<OpenInPrimitive defaultOpen query="How do I reset my password?">
			<OpenInTrigger />
			<OpenInContent>
				<OpenInLabel>Continue this conversation</OpenInLabel>
				<OpenInSeparator />
				<OpenInChatGPT />
				<OpenInClaude />
				<OpenInT3 />
			</OpenInContent>
		</OpenInPrimitive>
	),
};

export const PackageInfo: Story = {
	render: () => (
		<PackageInfoPrimitive changeType="minor" className="w-80" currentVersion="1.2.0" name="@repo/ui" newVersion="1.3.0">
			<PackageInfoHeader>
				<PackageInfoName />
				<PackageInfoChangeType />
			</PackageInfoHeader>
			<PackageInfoVersion />
			<PackageInfoDescription>Adds AI Elements component stories.</PackageInfoDescription>
			<PackageInfoContent>
				<PackageInfoDependencies>
					<PackageInfoDependency name="react" version="19.2.0" />
					<PackageInfoDependency name="ai" version="7.0.32" />
				</PackageInfoDependencies>
			</PackageInfoContent>
		</PackageInfoPrimitive>
	),
};

export const Panel: Story = {
	render: () => (
		<ReactFlowProvider>
			<div className="h-56 w-full rounded-lg border">
				<CanvasPrimitive edges={demoFlowEdges} nodes={demoFlowNodes}>
					<PanelPrimitive position="top-left">
						<span className="px-2 py-1 text-muted-foreground text-xs">2 nodes</span>
					</PanelPrimitive>
				</CanvasPrimitive>
			</div>
		</ReactFlowProvider>
	),
};

export const Persona: Story = {
	render: () => {
		const [state, setState] = useState<PersonaState>("idle");
		const states: PersonaState[] = ["idle", "listening", "thinking", "speaking"];

		return (
			<div className="flex flex-col items-center gap-4">
				<PersonaPrimitive state={state} variant="obsidian" />
				<div className="flex gap-2">
					{states.map((s) => (
						<Button key={s} onClick={() => setState(s)} size="sm" variant={state === s ? "default" : "outline"}>
							{s}
						</Button>
					))}
				</div>
			</div>
		);
	},
};

export const Plan: Story = {
	render: () => (
		<PlanPrimitive className="w-96" defaultOpen>
			<PlanHeader>
				<div>
					<PlanTitle>Weekly wellness plan</PlanTitle>
					<PlanDescription>3 steps generated from your last 5 check-ins</PlanDescription>
				</div>
				<PlanAction>
					<PlanTrigger />
				</PlanAction>
			</PlanHeader>
			<PlanContent>
				<TaskPrimitive defaultOpen>
					<TaskTrigger title="Morning routine" />
					<TaskContent>
						<TaskItem>10 minutes of light stretching</TaskItem>
					</TaskContent>
				</TaskPrimitive>
			</PlanContent>
		</PlanPrimitive>
	),
};

export const PromptInput: Story = {
	render: () => (
		<PromptInputPrimitive className="w-[28rem]" onSubmit={() => {}}>
			<PromptInputBody>
				<PromptInputTextarea />
			</PromptInputBody>
			<PromptInputFooter>
				<PromptInputTools>
					<PromptInputButton tooltip="Attach file">
						<PaperclipIcon className="size-4" />
					</PromptInputButton>
					<PromptInputButton tooltip="Voice input">
						<MicIcon className="size-4" />
					</PromptInputButton>
				</PromptInputTools>
				<PromptInputSubmit status="ready" />
			</PromptInputFooter>
		</PromptInputPrimitive>
	),
};

export const Queue: Story = {
	render: () => (
		<QueuePrimitive className="w-96">
			<QueueSection defaultOpen>
				<QueueSectionTrigger>
					<QueueSectionLabel count={2} icon={<ListIcon className="size-3.5" />} label="queued messages" />
				</QueueSectionTrigger>
				<QueueSectionContent>
					<QueueList>
						<QueueItem>
							<div className="flex items-start gap-2">
								<QueueItemIndicator completed />
								<QueueItemContent completed>Summarize today's session</QueueItemContent>
							</div>
						</QueueItem>
						<QueueItem>
							<div className="flex items-start gap-2">
								<QueueItemIndicator />
								<QueueItemContent>Draft a follow-up email</QueueItemContent>
							</div>
							<QueueItemDescription>Waiting on user confirmation</QueueItemDescription>
						</QueueItem>
					</QueueList>
				</QueueSectionContent>
			</QueueSection>
		</QueuePrimitive>
	),
};

export const Reasoning: Story = {
	render: () => (
		<ReasoningPrimitive className="w-96" defaultOpen duration={4}>
			<ReasoningTrigger />
			<ReasoningContent>
				The user mentioned trouble sleeping and low energy. I should ask about their evening routine
				before suggesting changes.
			</ReasoningContent>
		</ReasoningPrimitive>
	),
};

export const Sandbox: Story = {
	render: () => (
		<SandboxPrimitive className="w-[28rem]" defaultOpen>
			<SandboxHeader state="output-available" title="run-tests.sh" />
			<SandboxContent>
				<SandboxTabs defaultValue="output">
					<SandboxTabsBar>
						<SandboxTabsList>
							<SandboxTabsTrigger value="output">Output</SandboxTabsTrigger>
							<SandboxTabsTrigger value="files">Files</SandboxTabsTrigger>
						</SandboxTabsList>
					</SandboxTabsBar>
					<SandboxTabContent value="output">
						<pre className="p-3 font-mono text-xs">{"$ pnpm test\n13 passed"}</pre>
					</SandboxTabContent>
					<SandboxTabContent value="files">
						<p className="p-3 text-muted-foreground text-xs">2 files changed</p>
					</SandboxTabContent>
				</SandboxTabs>
			</SandboxContent>
		</SandboxPrimitive>
	),
};

export const SchemaDisplay: Story = {
	render: () => (
		<SchemaDisplayPrimitive
			className="w-[30rem]"
			description="Retrieve a single user's profile."
			method="GET"
			parameters={[
				{
					description: "The user's unique identifier.",
					location: "path",
					name: "id",
					required: true,
					type: "string",
				},
			]}
			path="/users/{id}"
			responseBody={[
				{ name: "id", type: "string" },
				{ name: "email", type: "string" },
				{ name: "createdAt", type: "string" },
			]}
		/>
	),
};

export const Shimmer: Story = {
	render: () => <AiShimmer duration={1.5}>Generating response...</AiShimmer>,
};

export const Snippet: Story = {
	render: () => (
		<SnippetPrimitive className="w-96" code="pnpm add @repo/ui">
			<SnippetAddon>
				<SnippetText>$</SnippetText>
			</SnippetAddon>
			<SnippetInput />
			<SnippetAddon>
				<SnippetCopyButton />
			</SnippetAddon>
		</SnippetPrimitive>
	),
};

export const Sources: Story = {
	render: () => (
		// biome-ignore lint: SourcesProps is pre-existing typed as plain div props even though Sources renders a Collapsible under the hood.
		<SourcesPrimitive {...({ defaultOpen: true } as object)}>
			<SourcesTrigger count={2} />
			<SourcesContent>
				<SourcePrimitive
					href="https://en.wikipedia.org/wiki/Cognitive_behavioral_therapy"
					title="Cognitive behavioral therapy — Wikipedia"
				/>
				<SourcePrimitive
					href="https://www.apa.org/ptsd-guideline/treatments/cognitive-behavioral-therapy"
					title="APA: CBT Treatment Guideline"
				/>
			</SourcesContent>
		</SourcesPrimitive>
	),
};

export const SpeechInput: Story = {
	render: () => <SpeechInputPrimitive onTranscriptionChange={() => {}} />,
};

export const StackTrace: Story = {
	render: () => {
		const trace = [
			"TypeError: Cannot read properties of undefined (reading 'id')",
			"    at getUserSession (/app/lib/session.ts:42:18)",
			"    at async handler (/app/api/session/route.ts:10:22)",
		].join("\n");

		return (
			<StackTracePrimitive className="w-[28rem]" defaultOpen trace={trace}>
				<StackTraceHeader>
					<StackTraceError>
						<StackTraceErrorType />
						<StackTraceErrorMessage />
					</StackTraceError>
					<StackTraceActions>
						<StackTraceCopyButton />
						<StackTraceExpandButton />
					</StackTraceActions>
				</StackTraceHeader>
				<StackTraceContent>
					<StackTraceFrames />
				</StackTraceContent>
			</StackTracePrimitive>
		);
	},
};

export const Suggestion: Story = {
	render: () => (
		<SuggestionsPrimitive className="w-96">
			<SuggestionPrimitive onClick={() => {}} suggestion="Help me plan my week" />
			<SuggestionPrimitive onClick={() => {}} suggestion="Suggest a grounding exercise" />
			<SuggestionPrimitive onClick={() => {}} suggestion="Summarize my last session" />
		</SuggestionsPrimitive>
	),
};

export const Task: Story = {
	render: () => (
		<TaskPrimitive className="w-96" defaultOpen>
			<TaskTrigger title="Searching session notes" />
			<TaskContent>
				<TaskItem>Found 3 sessions mentioning "sleep"</TaskItem>
				<TaskItem>
					Reviewed <TaskItemFile>2024-03-emotional-checkin.md</TaskItemFile>
				</TaskItem>
			</TaskContent>
		</TaskPrimitive>
	),
};

export const Terminal: Story = {
	render: () => (
		<TerminalPrimitive
			className="w-[28rem]"
			output={"$ pnpm test\n[32m✓[0m auth.test.ts (13)\n[32mAll tests passed[0m"}
		/>
	),
};

export const TestResults: Story = {
	render: () => (
		<TestResultsPrimitive
			className="w-[26rem]"
			summary={{ duration: 842, failed: 1, passed: 11, skipped: 1, total: 13 }}
		>
			<TestResultsContent>
				<TestSuite name="auth.test.ts" status="failed">
					<TestSuiteName />
					<TestSuiteStats failed={1} passed={2} />
					<TestSuiteContent>
						<Test duration={12} name="logs in with valid credentials" status="passed" />
						<Test duration={340} name="rejects invalid password" status="failed" />
						<TestError className="mx-4 mb-2">
							<TestErrorMessage>Expected 401, received 200</TestErrorMessage>
							<TestErrorStack>{"at Object.<anonymous> (auth.test.ts:24:5)"}</TestErrorStack>
						</TestError>
					</TestSuiteContent>
				</TestSuite>
			</TestResultsContent>
		</TestResultsPrimitive>
	),
};

export const Tool: Story = {
	render: () => (
		<ToolPrimitive className="w-96" defaultOpen>
			<ToolHeader state="output-available" type="tool-getWeather" />
			<ToolContent>
				<ToolInput input={{ city: "Stockholm" }} />
				<ToolOutput errorText={undefined} output={{ condition: "Cloudy", temperatureC: 4 }} />
			</ToolContent>
		</ToolPrimitive>
	),
};

export const Toolbar: Story = {
	render: () => (
		<ReactFlowProvider>
			<div className="h-56 w-full rounded-lg border">
				<CanvasPrimitive edges={[]} nodes={[{ data: { label: "Selected node" }, id: "n1", position: { x: 80, y: 60 } }]}>
					<ToolbarPrimitive isVisible nodeId="n1">
						<Button size="sm" variant="ghost">
							Rename
						</Button>
						<Button size="sm" variant="ghost">
							Delete
						</Button>
					</ToolbarPrimitive>
				</CanvasPrimitive>
			</div>
		</ReactFlowProvider>
	),
};

export const Transcription: Story = {
	render: () => {
		const segments: TranscriptionResult["segments"] = [
			{ endSecond: 3.2, startSecond: 0, text: "Let's start with how your week has been." },
			{ endSecond: 6.5, startSecond: 3.2, text: "It's been a bit overwhelming, honestly." },
			{ endSecond: 9, startSecond: 6.5, text: "Can you tell me more about that?" },
		];
		const [time, setTime] = useState(4);

		return (
			<TranscriptionPrimitive className="w-96" currentTime={time} onSeek={setTime} segments={segments}>
				{(segment, index) => <TranscriptionSegment index={index} key={index} segment={segment} />}
			</TranscriptionPrimitive>
		);
	},
};

export const VoiceSelector: Story = {
	render: () => (
		<VoiceSelectorPrimitive defaultOpen defaultValue="aria">
			<VoiceSelectorTrigger render={<Button variant="outline" />}>Select a voice</VoiceSelectorTrigger>
			<VoiceSelectorContent>
				<VoiceSelectorInput />
				<VoiceSelectorList>
					<VoiceSelectorEmpty />
					<VoiceSelectorGroup heading="English">
						<VoiceSelectorItem value="aria">
							<VoiceSelectorName>Aria</VoiceSelectorName>
							<VoiceSelectorAttributes>
								<VoiceSelectorGender value="female" />
								<VoiceSelectorBullet />
								<VoiceSelectorAccent value="american" />
							</VoiceSelectorAttributes>
							<VoiceSelectorPreview />
						</VoiceSelectorItem>
						<VoiceSelectorItem value="magnus">
							<VoiceSelectorName>Magnus</VoiceSelectorName>
							<VoiceSelectorAttributes>
								<VoiceSelectorGender value="male" />
								<VoiceSelectorBullet />
								<VoiceSelectorAccent value="british" />
							</VoiceSelectorAttributes>
							<VoiceSelectorPreview />
						</VoiceSelectorItem>
					</VoiceSelectorGroup>
				</VoiceSelectorList>
			</VoiceSelectorContent>
		</VoiceSelectorPrimitive>
	),
};

export const WebPreview: Story = {
	render: () => (
		<WebPreviewPrimitive className="h-72 w-full" defaultUrl="https://example.com">
			<WebPreviewNavigation>
				<WebPreviewNavigationButton disabled tooltip="Back">
					<ArrowLeftIcon className="size-4" />
				</WebPreviewNavigationButton>
				<WebPreviewNavigationButton disabled tooltip="Forward">
					<ArrowRightIcon className="size-4" />
				</WebPreviewNavigationButton>
				<WebPreviewUrl />
			</WebPreviewNavigation>
			<WebPreviewBody src="about:blank" />
			<WebPreviewConsole logs={[{ level: "log", message: "Preview ready", timestamp: new Date() }]} />
		</WebPreviewPrimitive>
	),
};
