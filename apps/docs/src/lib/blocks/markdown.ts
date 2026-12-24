import { REACT_ONLY_NOTE } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";
import {
	BLOCKS,
	type BlockMeta,
	CATEGORIES,
	getBlockCode,
	getCategory,
	installCommand,
	relatedBlocks,
	sourceUrl,
} from "./index";

/**
 * The Blocks as markdown, for LLMs: `/blocks.md` lists them and
 * `/blocks/{id}.md` has one with its source, from the same catalog and files
 * as the gallery.
 */

const blockUrl = (id: string) => absoluteUrl(`/blocks/${id}`);

const blockLine = (block: BlockMeta) =>
	`- [${block.title}](${blockUrl(block.id)}.md) (${block.difficulty}): ${block.description}`;

/** `/blocks.md` */
export function blocksIndexMarkdown(): string {
	return [
		"# Stepperize Blocks",
		"",
		"> Complete stepper UIs to copy, built on the `@stepperize/react` primitives, shadcn/ui and Tailwind CSS.",
		"",
		REACT_ONLY_NOTE,
		"",
		`Install one in a project with shadcn/ui set up: \`${installCommand("<id>")}\`. Each file below has a block's source, when to use it and its accessibility notes.`,
		"",
		...CATEGORIES.flatMap((category) => [
			`## ${category.name}`,
			"",
			category.description,
			"",
			...BLOCKS.filter((block) => block.category === category.id).map(
				blockLine,
			),
			"",
		]),
	].join("\n");
}

/** `/blocks/{id}.md` */
export function blockMarkdown(block: BlockMeta): string {
	const related = relatedBlocks(block.id);
	const notes = [
		["When to use it", block.useCase],
		["Accessibility", block.accessibility],
		["Customization", block.customization],
	].filter((note): note is [string, string] => Boolean(note[1]));
	return [
		`# ${block.title}`,
		"",
		`> ${block.description}`,
		"",
		REACT_ONLY_NOTE,
		"",
		`- Category: ${getCategory(block.category)?.name ?? block.category}`,
		`- Difficulty: ${block.difficulty}`,
		`- Install: \`${installCommand(block.id)}\``,
		`- Preview: ${blockUrl(block.id)}`,
		`- Source file: ${sourceUrl(block.id)}`,
		"",
		...notes.flatMap(([title, text]) => [`## ${title}`, "", text, ""]),
		"## Source",
		"",
		"```tsx",
		getBlockCode(block.id).trim(),
		"```",
		"",
		...(related.length
			? ["## Related blocks", "", ...related.map(blockLine), ""]
			: []),
	].join("\n");
}
