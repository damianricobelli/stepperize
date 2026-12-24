import { createFileRoute } from "@tanstack/react-router";
import { llmsTxt, MARKDOWN_HEADERS } from "@/lib/llms";

/** The landing page for agents: the same index as `/llms.txt`. */
export const Route = createFileRoute("/index.md")({
	server: {
		handlers: {
			GET: () => new Response(llmsTxt(), { headers: MARKDOWN_HEADERS }),
		},
	},
});
