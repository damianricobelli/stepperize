import solid from "@solidjs/vite-plugin";
import { playwright } from "@vitest/browser-playwright";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import type { BrowserCommand } from "vitest/node";

/** Renders a hydration fixture (an export of `fixtures.tsx`) with the server build of Solid. */
const renderOnServer: BrowserCommand<[name: string]> = async ({ project }, name) => {
	const { renderToString, generateHydrationScript } = await project.vite.ssrLoadModule("@solidjs/web");
	const fixtures = await project.vite.ssrLoadModule("/src/tests/fixtures.tsx");
	return { html: renderToString(fixtures[name]) as string, script: generateHydrationScript() as string };
};

/** In a browser project, Solid's plugin resolves the browser build even for what `renderOnServer` loads. */
const serverConditions: Plugin = {
	name: "server-conditions",
	enforce: "post",
	configEnvironment(name, { resolve }) {
		if (name === "ssr" && resolve) resolve.conditions = resolve.conditions?.filter((each) => each !== "browser");
	},
};

export default defineConfig({
	// Hydratable output, so the same test files can render and hydrate: in tests the plugin turns it off.
	plugins: [solid({ ssr: true, solid: { hydratable: true } }), serverConditions],
	test: {
		projects: [
			{ extends: true, test: { name: "server", environment: "node", include: ["src/tests/server.test.tsx"] } },
			{
				extends: true,
				test: {
					name: "browser",
					include: ["src/tests/**/*.test.tsx"],
					exclude: ["src/tests/server.test.tsx"],
					browser: {
						enabled: true,
						headless: true,
						provider: playwright({
							actionTimeout: 5000,
							launchOptions: { executablePath: process.env.STEPPERIZE_CHROMIUM_PATH },
						}),
						instances: [{ browser: "chromium" }],
						commands: { renderOnServer },
					},
				},
			},
		],
	},
});
