import { loader } from "fumadocs-core/source";
import { defineDocs } from "fumadocs-mdx/macro";
import { EDIT_SOURCE_EXPORT } from "@/lib/mdx/editable-source";

// Read at build time by the fumadocs-mdx Vite plugin: `dir` must stay a literal.
const docs = defineDocs({
	dir: "content/docs",
	docs: {
		lastModified: true,
		postprocess: { valueToExport: [EDIT_SOURCE_EXPORT] },
	},
});

export const source = loader({
	baseUrl: "",
	source: docs.toFumadocsSource(),
});

/** The compiled content alone, loaded page by page: what the browser renders. */
export const docsClient = docs.client();
