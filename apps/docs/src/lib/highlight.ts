import { createServerFn } from "@tanstack/react-start";
import { highlight } from "fumadocs-core/highlight";
import { renderToStaticMarkup } from "react-dom/server";

/** Languages the Blocks gallery highlights (all bundled with Highlights). */
type HighlightLang = "tsx" | "ts" | "jsx" | "js" | "json" | "bash";

/**
 * Server-side highlighting for the Blocks gallery.
 *
 * Returns a serializable HTML string (dual light/dark themes via CSS vars) so it
 * can be used from route loaders (SSR'd) *and* called as an RPC from the client
 * when a Code tab opens — without shipping the highlighter to the browser.
 */
export const highlightCode = createServerFn({ method: "POST" })
	.validator((data: { code: string; lang?: HighlightLang }) => data)
	.handler(async ({ data }) => {
		const lang: HighlightLang = data.lang ?? "tsx";
		// GitHub Light and Dark in `--shiki-*` variables are Fumadocs' defaults.
		const html = renderToStaticMarkup(await highlight(data.code, { lang }));
		return { html };
	});
