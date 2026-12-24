import { createHash } from "node:crypto";
import { absoluteUrl, SITE } from "@/lib/site";
import { version } from "../../../../packages/react/package.json";
import SKILL from "../../../../skills/stepperize/SKILL.md?raw";

/**
 * The agent skill of `skills/stepperize`, which `npx skills add` installs from
 * the repository, and the manifests that let an agent find it from the domain.
 * Server only: it hashes the skill.
 */

export const SKILL_MARKDOWN = SKILL;

export const SKILL_PATH = "/.well-known/agent-skills/stepperize/SKILL.md";

const field = (name: string) => {
	const value = new RegExp(`^${name}: (.+)$`, "m").exec(SKILL)?.[1];
	if (!value) throw new Error(`skills/stepperize/SKILL.md has no ${name}`);
	return value;
};

/** `/.well-known/agent-skills/index.json`: https://github.com/cloudflare/agent-skills-discovery-rfc */
export function agentSkillsIndex() {
	return {
		$schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
		skills: [
			{
				name: field("name"),
				type: "skill-md",
				description: field("description"),
				url: SKILL_PATH,
				digest: `sha256:${createHash("sha256").update(SKILL).digest("hex")}`,
			},
		],
	};
}

/** `/.well-known/ai-catalog.json`: https://agenticresourcediscovery.org/spec/ */
export function aiCatalog() {
	return {
		specVersion: "1.0",
		host: {
			displayName: SITE.name,
			documentationUrl: absoluteUrl("/llms.txt"),
		},
		entries: [
			{
				identifier: "urn:air:stepperize.com:stepperize:skill",
				type: "application/agent-skills+md",
				url: absoluteUrl(SKILL_PATH),
				displayName: SITE.name,
				description: field("description"),
				version,
				representativeQueries: [
					"Build a multi-step form with validation on every step in React",
					"Add a checkout or onboarding wizard to a Vue, Svelte, Solid or Angular app",
					"Skip or branch steps of a wizard depending on the answers",
					"Save a multi-step form and let the user resume it later",
					"Migrate Stepperize from v8 to v9",
				],
			},
		],
	};
}
