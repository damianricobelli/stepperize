import { describe, expect, it } from "vitest";
import {
	markdownPath,
	negotiateMarkdown,
	prefersMarkdown,
} from "./markdown-negotiation";

const BROWSER =
	"text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8";

/** A site with one page, one redirect and the 406 the router gives to other types. */
function site(request: Request): Response {
	const { pathname } = new URL(request.url);
	if (pathname === "/docs/v9/react.md") {
		return new Response("# React", {
			headers: {
				"Content-Type": "text/markdown",
				"Cache-Control": "public, max-age=3600",
			},
		});
	}
	if (pathname.endsWith(".md")) return new Response("", { status: 404 });
	if (!request.headers.get("accept")?.includes("text/html")) {
		return new Response("", { status: 406 });
	}
	if (pathname === "/docs/latest") {
		return new Response(null, {
			status: 307,
			headers: { Location: "/docs/v9/react" },
		});
	}
	return pathname === "/docs/v9/react"
		? new Response("<h1>React</h1>", {
				headers: { "Content-Type": "text/html" },
			})
		: new Response("", { status: 404 });
}

const get = (path: string, accept: string) =>
	negotiateMarkdown(
		new Request(`https://www.stepperize.com${path}`, { headers: { accept } }),
		site,
	);

describe("markdownPath", () => {
	it.each([
		["/", "/index.md"],
		["/docs/v9/react/", "/docs/v9/react.md"],
		["/docs/v9/vue/guides/forms", "/docs/v9/vue/guides/forms.md"],
		["/blocks", "/blocks.md"],
		["/blocks/circular", "/blocks/circular.md"],
		["/studio", "/studio.md"],
	])("%s has %s", (page, markdown) => {
		expect(markdownPath(page)).toBe(markdown);
	});

	it.each([
		"/docs/v9/react.md",
		"/docs/v9/vue/llms.txt",
		"/llms.txt",
		"/api/search",
		"/r/circular.json",
		"/docsify",
	])("%s has none", (path) => {
		expect(markdownPath(path)).toBeUndefined();
	});
});

describe("prefersMarkdown", () => {
	it("is for clients that name markdown, not for browsers or curl", () => {
		expect(prefersMarkdown("text/markdown")).toBe(true);
		expect(prefersMarkdown("text/markdown, text/html, */*")).toBe(true);
		expect(prefersMarkdown("text/html, text/markdown;q=0.5")).toBe(false);
		expect(prefersMarkdown("text/markdown;q=0")).toBe(false);
		expect(prefersMarkdown(BROWSER)).toBe(false);
		expect(prefersMarkdown("*/*")).toBe(false);
		expect(prefersMarkdown(null)).toBe(false);
	});
});

describe("negotiateMarkdown", () => {
	it("answers a page with its markdown, never cached under the page's URL", async () => {
		const response = await get("/docs/v9/react", "text/markdown");
		expect(await response.text()).toBe("# React");
		expect(response.headers.get("cache-control")).toBe("private, no-store");
		expect(response.headers.get("vary")).toContain("Accept");
	});

	it("gives browsers the page, with a link to its markdown", async () => {
		const response = await get("/docs/v9/react", BROWSER);
		expect(await response.text()).toBe("<h1>React</h1>");
		expect(response.headers.get("vary")).toContain("Accept");
		expect(response.headers.get("link")).toContain(
			'</docs/v9/react.md>; rel="alternate"; type="text/markdown"',
		);
	});

	it("follows redirects and 404s instead of failing with a 406", async () => {
		const moved = await get("/docs/latest", "text/markdown");
		expect(moved.status).toBe(307);
		expect(moved.headers.get("location")).toBe("/docs/v9/react");
		expect((await get("/docs/v9/nope", "text/markdown")).status).toBe(404);
	});

	it("names the page a .md file comes from as its canonical", async () => {
		const response = await get("/docs/v9/react.md", "*/*");
		expect(response.headers.get("link")).toContain(
			'</docs/v9/react>; rel="canonical"',
		);
		expect(response.headers.get("cache-control")).toBe("public, max-age=3600");
	});
});
