"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

export function McpUrlCopy({ url }: { url: string }) {
	const [copied, setCopied] = useState(false);

	async function handleCopy() {
		await navigator.clipboard.writeText(url);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	}

	return (
		<div className="flex w-full items-center gap-2 border-2 border-primary bg-primary/5 p-3">
			<code className="min-w-0 flex-1 truncate font-mono text-sm text-foreground">
				{url}
			</code>
			<Button
				type="button"
				variant="default"
				size="icon"
				onClick={handleCopy}
				aria-label={copied ? "MCP URL copied" : "Copy MCP URL"}
				className="shrink-0"
			>
				{copied ? <Check /> : <Copy />}
			</Button>
		</div>
	);
}
