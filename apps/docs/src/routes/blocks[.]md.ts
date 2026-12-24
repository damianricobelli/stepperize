import { createFileRoute } from "@tanstack/react-router";
import { blocksIndexMarkdown } from "@/lib/blocks/markdown";
import { MARKDOWN_HEADERS } from "@/lib/llms";

/** Every block, for agents. One block's source is at `/blocks/{id}.md`. */
export const Route = createFileRoute("/blocks.md")({
	server: {
		handlers: {
			GET: () =>
				new Response(blocksIndexMarkdown(), { headers: MARKDOWN_HEADERS }),
		},
	},
});
