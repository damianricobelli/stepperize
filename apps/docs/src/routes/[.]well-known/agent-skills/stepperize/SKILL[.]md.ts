import { createFileRoute } from "@tanstack/react-router";
import { SKILL_MARKDOWN } from "@/lib/agent-skill";
import { MARKDOWN_HEADERS } from "@/lib/llms";

/** The Stepperize skill for coding agents, from `skills/stepperize`. */
export const Route = createFileRoute(
	"/.well-known/agent-skills/stepperize/SKILL.md",
)({
	server: {
		handlers: {
			GET: () => new Response(SKILL_MARKDOWN, { headers: MARKDOWN_HEADERS }),
		},
	},
});
