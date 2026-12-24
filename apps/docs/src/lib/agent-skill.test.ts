import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
	agentSkillsIndex,
	aiCatalog,
	SKILL_MARKDOWN,
	SKILL_PATH,
} from "./agent-skill";
import { BLOCKS } from "./blocks/catalog.mjs";
import { blockMarkdown, blocksIndexMarkdown } from "./blocks/markdown";
import { FRAMEWORKS } from "./frameworks";

const DOCS = fileURLToPath(new URL("../../content/docs/docs", import.meta.url));

describe("agent skill", () => {
	it("is published with the digest of the file it serves", () => {
		const [skill] = agentSkillsIndex().skills;
		expect(skill.name).toBe("stepperize");
		// The limit of https://agentskills.io/specification
		expect(skill.description.length).toBeLessThanOrEqual(1024);
		expect(skill.url).toBe(SKILL_PATH);
		expect(skill.digest).toBe(
			`sha256:${createHash("sha256").update(SKILL_MARKDOWN).digest("hex")}`,
		);
		expect(aiCatalog().entries[0].url).toBe(
			`https://www.stepperize.com${SKILL_PATH}`,
		);
	});

	it("sends every framework to its own docs", () => {
		for (const { id } of FRAMEWORKS) {
			expect(SKILL_MARKDOWN).toContain(
				`https://www.stepperize.com/docs/v9/${id}/llms.txt`,
			);
		}
	});

	it("only links docs pages that exist", () => {
		const links = [
			...SKILL_MARKDOWN.matchAll(
				/https:\/\/www\.stepperize\.com\/docs\/([\w/-]+)\.md/g,
			),
		];
		expect(links.length).toBeGreaterThan(0);
		for (const [, page] of links) {
			expect(
				existsSync(`${DOCS}/${page}.mdx`) ||
					existsSync(`${DOCS}/${page}/index.mdx`),
				page,
			).toBe(true);
		}
	});
});

describe("blocks as markdown", () => {
	it("lists every block, and gives each one its source and install command", () => {
		const index = blocksIndexMarkdown();
		for (const block of BLOCKS) {
			expect(index).toContain(`/blocks/${block.id}.md`);
			const text = blockMarkdown(block);
			expect(text).toContain(`/r/${block.id}.json`);
			expect(text).toContain("@stepperize/react");
		}
	});
});
