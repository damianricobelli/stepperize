import { createFileRoute, notFound } from "@tanstack/react-router";
import { BlockDetail } from "@/components/blocks-gallery/block-detail";
import { getBlock, getBlockCode } from "@/lib/blocks";
import { blockMarkdown } from "@/lib/blocks/markdown";
import { highlightCode } from "@/lib/highlight";
import { MARKDOWN_HEADERS } from "@/lib/llms";
import {
	blockSeoMeta,
	blockSourceCodeLd,
	breadcrumbLd,
	jsonLdScript,
	seo,
} from "@/lib/seo";

export const Route = createFileRoute("/blocks/$blockId")({
	component: BlockDetailPage,
	server: {
		handlers: {
			// `{id}.md` is the block as markdown; everything else renders the page.
			GET: ({ params, next }) => {
				if (!params.blockId.endsWith(".md")) return next();
				const block = getBlock(params.blockId.slice(0, -3));
				if (!block) {
					return new Response("Not found. See /blocks.md for every block.", {
						status: 404,
						headers: { "Content-Type": "text/plain; charset=utf-8" },
					});
				}
				return new Response(blockMarkdown(block), {
					headers: MARKDOWN_HEADERS,
				});
			},
		},
	},
	loader: async ({ params }) => {
		const block = getBlock(params.blockId);
		if (!block) throw notFound();
		const code = getBlockCode(block.id);
		const { html } = await highlightCode({ data: { code, lang: "tsx" } });
		return { codeHtml: html };
	},
	head: ({ params }) => {
		const block = getBlock(params.blockId);
		if (!block) {
			return seo({
				title: "Block not found",
				canonical: `/blocks/${params.blockId}`,
			});
		}
		const meta = blockSeoMeta(block);
		const head = seo({
			title: meta.title,
			description: meta.description,
			keywords: meta.keywords,
			socialSection: "React block · shadcn/ui",
			canonical: `/blocks/${block.id}`,
			type: "article",
		});
		return {
			...head,
			links: [
				...head.links,
				{
					rel: "alternate",
					type: "text/markdown",
					href: `/blocks/${block.id}.md`,
				},
			],
			scripts: [
				jsonLdScript(blockSourceCodeLd(block)),
				jsonLdScript(
					breadcrumbLd([
						{ name: "Stepperize", url: "/" },
						{ name: "Blocks", url: "/blocks" },
						{ name: block.title, url: `/blocks/${block.id}` },
					]),
				),
			],
		};
	},
});

function BlockDetailPage() {
	const { blockId } = Route.useParams();
	const { codeHtml } = Route.useLoaderData();
	const block = getBlock(blockId);
	if (!block) return null;
	return <BlockDetail block={block} codeHtml={codeHtml} />;
}
