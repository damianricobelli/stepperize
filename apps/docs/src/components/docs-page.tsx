import {
	DocsBody,
	DocsDescription,
	DocsPage,
	DocsTitle,
	EditOnGitHub,
	PageLastUpdate,
} from "fumadocs-ui/layouts/docs/page";
import { use } from "react";
import { GITHUB_URL } from "@/components/site/brand";
import { docsClient } from "@/lib/source";
import { getMDXComponents } from "./mdx";

export type DocsPageProps = {
	description?: string;
	editPath: string;
	full?: boolean;
	lastModified?: string | Date;
	/** The page's file, relative to `content/docs`: its content is loaded by it. */
	path: string;
	title: string;
};

export function DocsPageContent(props: DocsPageProps) {
	const page = docsClient.getPage(props.path);
	if (!page) throw new Error(`No compiled content for ${props.path}`);
	// The route's loader preloaded it, so this does not suspend on navigation.
	const { body: MDX, toc } = use(page.load());

	return (
		<DocsPage
			full={props.full}
			tableOfContent={{
				style: "clerk",
			}}
			toc={toc}
		>
			<DocsTitle>{props.title}</DocsTitle>
			<DocsDescription>{props.description}</DocsDescription>
			<DocsBody>
				<MDX components={getMDXComponents()} />
			</DocsBody>
			<div className="flex flex-row flex-wrap items-center justify-between gap-4 empty:hidden">
				<EditOnGitHub href={`${GITHUB_URL}/blob/main/${props.editPath}`} />
				{props.lastModified && (
					<PageLastUpdate date={new Date(props.lastModified)} />
				)}
			</div>
		</DocsPage>
	);
}
