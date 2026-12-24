import { highlight } from "fumadocs-core/highlight";
import { transformerTwoslash } from "fumadocs-twoslash";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

it("resolves native TypeScript information through the installed Twoslash transformer", async () => {
	const html = renderToStaticMarkup(
		await highlight('const greeting = "hello";\ngreeting;', {
			lang: "ts",
			transformers: [transformerTwoslash({ explicitTrigger: false })],
		}),
	);
	expect(html).toContain("twoslash-hover");
	expect(html).toContain("greeting");
	expect(html).toContain("twoslash-popup-code");
});
