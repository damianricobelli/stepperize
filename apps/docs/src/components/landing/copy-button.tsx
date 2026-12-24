"use client";

import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Copies `text`, and says so to the eye and to screen readers. */
export function CopyButton({ text, label }: { text: string; label: string }) {
	const [copied, setCopied] = useState(false);
	const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(text);
			setCopied(true);
			clearTimeout(resetTimer.current);
			resetTimer.current = setTimeout(() => setCopied(false), 1600);
		} catch {
			/* clipboard unavailable */
		}
	};

	return (
		<>
			<button
				type="button"
				onClick={copy}
				aria-label={copied ? "Copied" : `Copy ${label}`}
				className="pressable relative inline-flex size-8 shrink-0 pointer-coarse:size-10 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
			>
				<Copy
					aria-hidden
					className={cn(
						"size-3.5 transition-[opacity,transform,filter] duration-200 ease-out-strong",
						copied && "scale-50 opacity-0 blur-[2px]",
					)}
				/>
				<Check
					aria-hidden
					className={cn(
						"absolute size-3.5 text-emerald-500 transition-[opacity,transform,filter] duration-200 ease-out-strong",
						!copied && "scale-50 opacity-0 blur-[2px]",
					)}
				/>
			</button>
			<span className="sr-only" aria-live="polite">
				{copied ? `Copied the ${label}` : ""}
			</span>
		</>
	);
}
