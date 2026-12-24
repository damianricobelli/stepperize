/**
 * The markdown version of a page, at the page's own URL.
 *
 * Every page has one at `{page}.md`. Agents that ask for a page with
 * `Accept: text/markdown` get it without knowing that URL, and every HTML page
 * says where it is in its `Link` header.
 */

/** The pages with a markdown version: the landing page, docs, Blocks and Studio. */
const MARKDOWN_PAGE = /^\/(?:(?:docs|blocks)(?:\/[^.]+)?|studio)$/;

/** `/docs/v9/react` -> `/docs/v9/react.md`, or undefined for anything that is not such a page. */
export function markdownPath(pathname: string): string | undefined {
	if (pathname === "/") return "/index.md";
	const page = pathname.replace(/\/+$/, "");
	return MARKDOWN_PAGE.test(page) ? `${page}.md` : undefined;
}

/** The page a `.md` file is the markdown version of. */
function pagePath(pathname: string): string | undefined {
	if (!pathname.endsWith(".md")) return undefined;
	const page = pathname === "/index.md" ? "/" : pathname.slice(0, -3);
	return markdownPath(page) === pathname ? page : undefined;
}

/** The quality of a media type in an `Accept` header, 0 when it is not named. */
function quality(accept: string, mediaType: string): number {
	for (const range of accept.toLowerCase().split(",")) {
		const [type, ...params] = range.split(";").map((part) => part.trim());
		if (type !== mediaType) continue;
		const q = params.find((param) => param.startsWith("q="));
		return q ? Number(q.slice(2)) || 0 : 1;
	}
	return 0;
}

/** Only a client that names `text/markdown` gets it: browsers never do. */
export function prefersMarkdown(accept: string | null): boolean {
	if (!accept) return false;
	const markdown = quality(accept, "text/markdown");
	return markdown > 0 && markdown >= quality(accept, "text/html");
}

function withHeaders(
	response: Response,
	edit: (headers: Headers) => void,
): Response {
	const headers = new Headers(response.headers);
	edit(headers);
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}

const DESCRIBED_BY = '</llms.txt>; rel="describedby"; type="text/plain"';

/** Wraps the site's handler with the markdown version of its pages. */
export async function negotiateMarkdown(
	request: Request,
	render: (request: Request) => Promise<Response> | Response,
): Promise<Response> {
	const { method } = request;
	if (method !== "GET" && method !== "HEAD") return render(request);

	const url = new URL(request.url);
	const markdown = markdownPath(url.pathname);
	if (!markdown) {
		const page = pagePath(url.pathname);
		const response = await render(request);
		if (!page || !response.ok) return response;
		return withHeaders(response, (headers) =>
			headers.append("Link", `<${page}>; rel="canonical", ${DESCRIBED_BY}`),
		);
	}

	let pageRequest = request;
	if (prefersMarkdown(request.headers.get("accept"))) {
		const response = await render(
			new Request(new URL(markdown, url), { method, headers: request.headers }),
		);
		if (response.ok) {
			return withHeaders(response, (headers) => {
				// It shares its URL with the HTML, so no cache may keep it.
				headers.set("Cache-Control", "private, no-store");
				headers.append("Vary", "Accept");
				headers.append("Link", DESCRIBED_BY);
			});
		}
		// No such markdown: a URL that redirects, or a page that does not exist.
		// Answer as for a browser, since the router refuses other types with a 406.
		const headers = new Headers(request.headers);
		headers.set("accept", "text/html");
		pageRequest = new Request(request.url, { method, headers });
	}

	const response = await render(pageRequest);
	return withHeaders(response, (headers) => {
		headers.append("Vary", "Accept");
		if (response.ok) {
			headers.append(
				"Link",
				`<${markdown}>; rel="alternate"; type="text/markdown", ${DESCRIBED_BY}`,
			);
		}
	});
}
