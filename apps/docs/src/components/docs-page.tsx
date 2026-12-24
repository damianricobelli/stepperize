import {
	MarkdownCopyButton,
	ViewOptionsPopover,
} from "fumadocs-ui/layouts/docs/page";
import {
	DocsBody,
	DocsDescription,
	DocsPage,
	DocsTitle,
} from "fumadocs-ui/page";
import type { ReactNode } from "react";
import { getMDXComponents } from "./mdx";
import { GITHUB_URL } from "./site/brand";

type ContentModule = {
	default: (props: {
		components?: ReturnType<typeof getMDXComponents>;
	}) => ReactNode | Promise<ReactNode>;
	frontmatter: {
		title?: string;
		description?: string;
		full?: boolean;
	};
	toc?: unknown;
};

export type DocsPageProps = {
	description?: string;
	editPath: string;
	full?: boolean;
	lastModified?: string | Date;
	/** The page as markdown, to copy or to open in an assistant. */
	markdownUrl: string;
	title: string;
	toc?: unknown;
};

export function renderDocsPage(content: ContentModule, props: DocsPageProps) {
	const MDX = content.default as (props: {
		components?: ReturnType<typeof getMDXComponents>;
	}) => ReactNode;
	const toc = content.toc ?? props.toc;

	return (
		<DocsPage
			editOnGithub={{
				owner: "damianricobelli",
				path: props.editPath,
				repo: "stepperize",
				sha: "main",
			}}
			full={props.full ?? content.frontmatter.full}
			lastUpdate={props.lastModified ? new Date(props.lastModified) : undefined}
			tableOfContent={{
				style: "clerk",
			}}
			toc={toc as never}
		>
			<DocsTitle>{props.title}</DocsTitle>
			<DocsDescription className="mb-0">{props.description}</DocsDescription>
			<div className="flex flex-wrap items-center gap-2 border-b pb-6">
				<MarkdownCopyButton markdownUrl={props.markdownUrl} />
				<ViewOptionsPopover
					markdownUrl={props.markdownUrl}
					githubUrl={`${GITHUB_URL}/blob/main/${props.editPath}`}
				/>
			</div>
			<DocsBody>
				<MDX components={getMDXComponents()} />
			</DocsBody>
		</DocsPage>
	);
}
