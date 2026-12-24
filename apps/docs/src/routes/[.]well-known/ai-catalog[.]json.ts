import { createFileRoute } from "@tanstack/react-router";
import { aiCatalog } from "@/lib/agent-skill";
import { JSON_HEADERS } from "@/lib/llms";

/** What the site offers to agents: https://agenticresourcediscovery.org/spec/ */
export const Route = createFileRoute("/.well-known/ai-catalog.json")({
	server: {
		handlers: {
			GET: () => Response.json(aiCatalog(), { headers: JSON_HEADERS }),
		},
	},
});
