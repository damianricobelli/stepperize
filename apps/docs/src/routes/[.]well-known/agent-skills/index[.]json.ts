import { createFileRoute } from "@tanstack/react-router";
import { agentSkillsIndex } from "@/lib/agent-skill";
import { JSON_HEADERS } from "@/lib/llms";

/** The skills an agent can install from this domain. */
export const Route = createFileRoute("/.well-known/agent-skills/index.json")({
	server: {
		handlers: {
			GET: () => Response.json(agentSkillsIndex(), { headers: JSON_HEADERS }),
		},
	},
});
