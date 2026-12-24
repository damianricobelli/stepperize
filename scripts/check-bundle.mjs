import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const root = fileURLToPath(new URL("../", import.meta.url));
const STEPS = '[{ id: "start", title: "Start" }, { id: "finish" }]';

/** Svelte ships its components as source: compile them the way an application's bundler would. */
function sveltePlugin(require, generate) {
	const { compile, compileModule } = require("svelte/compiler");
	return {
		name: "svelte",
		setup(build) {
			build.onLoad({ filter: /\.svelte$/ }, ({ path }) => ({
				contents: compile(readFileSync(path, "utf8"), { generate, dev: false, filename: path }).js.code,
			}));
			build.onLoad({ filter: /\.svelte\.js$/ }, ({ path }) => ({
				contents: compileModule(readFileSync(path, "utf8"), { generate, dev: false, filename: path }).js.code,
			}));
		},
	};
}

/**
 * Solid 1 and Solid 2 are the same package, built from two folders of the workspace:
 * each one is checked from its own, where Node finds its version of Solid.
 */
const solid = (folder, web) => ({
	name: folder,
	external: ["solid-js", "solid-js/*", "@solidjs/web"],
	// The package has no JSX, so the same built files render on the server.
	async verify({ definition, full }) {
		// Imported from inside the package, so Node picks the same ES module build of Solid the entry does.
		const dir = `${root}/packages/${folder}/node_modules/.cache/check-bundle`;
		mkdirSync(dir, { recursive: true });
		writeFileSync(
			`${dir}/solid.mjs`,
			`export { createComponent } from "solid-js";\nexport { renderToString } from "${web}";\n`,
		);
		const { createComponent, renderToString } = await import(pathToFileURL(`${dir}/solid.mjs`));
		const Shared = () => definition.useStepperContext().current.id;
		assert.match(
			renderToString(() =>
				createComponent(definition.Provider, {
					get children() {
						return createComponent(Shared, {});
					},
				}),
			),
			/start/,
		);
		if (!full) return;
		const { Stepper } = definition;
		assert.match(
			renderToString(() =>
				createComponent(Stepper.Root, {
					get children() {
						return createComponent(Stepper.Item, {
							step: "start",
							get children() {
								return createComponent(Stepper.Trigger, { children: "Start" });
							},
						});
					},
				}),
			),
			/stepper-trigger/,
		);
	},
});

/**
 * One entry per binding: what its bundler leaves external, and a server render
 * of the shared flow and of the primitives through the built public entries.
 */
const bindings = [
	{
		name: "react",
		external: ["react", "react/*"],
		async verify({ require, definition, full, output }) {
			const React = require("react");
			const { renderToString } = require("react-dom/server");
			function Shared() {
				return React.createElement("span", null, definition.useStepperContext().current.id);
			}
			assert.match(
				renderToString(React.createElement(definition.Provider, null, React.createElement(Shared))),
				/start/,
			);
			if (!full) {
				assert(
					!output.imports.some((entry) => entry.path === "react/jsx-runtime"),
					"Headless must not pull in JSX primitives",
				);
				return;
			}
			const { Stepper } = definition;
			assert.match(
				renderToString(
					React.createElement(
						Stepper.Root,
						null,
						React.createElement(Stepper.Item, { step: "start" }, React.createElement(Stepper.Trigger, null, "Start")),
					),
				),
				/stepper-trigger/,
			);
		},
	},
	{
		name: "vue",
		external: ["vue", "vue/*", "@vue/*"],
		async verify({ require, definition, full }) {
			const { createSSRApp, defineComponent, h } = await import(pathToFileURL(require.resolve("vue")));
			const { renderToString } = await import(pathToFileURL(require.resolve("vue/server-renderer")));
			const Shared = defineComponent({
				setup() {
					const stepper = definition.useStepperContext();
					return () => h("span", stepper.current.id);
				},
			});
			assert.match(await renderToString(createSSRApp(() => h(definition.Provider, null, () => h(Shared)))), /start/);
			if (!full) return;
			const { Stepper } = definition;
			assert.match(
				await renderToString(
					createSSRApp(() =>
						h(Stepper.Root, null, () =>
							h(Stepper.Item, { step: "start" }, () => h(Stepper.Trigger, null, () => "Start")),
						),
					),
				),
				/stepper-trigger/,
			);
		},
	},
	solid("solid", "solid-js/web"),
	solid("solid-v2", "@solidjs/web"),
	{
		name: "angular",
		external: ["@angular/*", "rxjs", "rxjs/*"],
		// Built in Angular Package Format: the entries are in `dist`, and the primary one imports the secondary by name.
		entry: (name) =>
			`${root}/packages/angular/dist/fesm2022/stepperize-angular${name.endsWith("/headless") ? "-headless" : ""}.mjs`,
		alias: {
			"@stepperize/angular/headless": `${root}/packages/angular/dist/fesm2022/stepperize-angular-headless.mjs`,
		},
		// Partially compiled, as Angular libraries are published: it needs an application's compiler to run.
		// Rendering on the server and hydration are covered by the package's own tests.
		importable: false,
		async verify({ full, code }) {
			assert(code.includes("injectStepper"), "Both entries have the signals API");
			assert.equal(code.includes("stepperRoot"), full, "Only the full entry has the directives");
			assert(code.includes("ngDeclareDirective") || !full, "The directives are published partially compiled");
		},
	},
	{
		name: "lit",
		external: ["lit", "lit/*", "@lit/*", "lit-html", "lit-html/*", "lit-element", "lit-element/*"],
		// The definition has no `Stepper` object: the primitives are directives on the controller.
		shape: false,
		async verify({ definition, full }) {
			const host = {
				addController() {},
				removeController() {},
				requestUpdate() {},
				updateComplete: Promise.resolve(true),
			};
			const controller = definition.controller(host, { snapshot: { step: "finish" } });
			assert.equal(controller.value.current.id, "finish");
			assert.equal(typeof controller.root, full ? "function" : "undefined", "Only the full entry has the directives");
		},
	},
	{
		name: "svelte",
		external: ["svelte", "svelte/*"],
		conditions: ["svelte", "browser", "production"],
		plugins: (require) => [sveltePlugin(require, "client")],
		// The built entries are Svelte source, which Node cannot import: render a server build of a page that uses them.
		async verify({ require, esbuild, entry, full }) {
			const dir = `${root}/packages/svelte/node_modules/.cache/check-bundle`;
			mkdirSync(dir, { recursive: true });
			const page = `${dir}/${full ? "full" : "headless"}.svelte`;
			writeFileSync(
				page,
				full
					? `<script>
	import { defineStepper } from ${JSON.stringify(entry)};
	const { Stepper } = defineStepper(${STEPS});
</script>
<Stepper.Root><Stepper.Item step="start"><Stepper.Trigger>Start</Stepper.Trigger></Stepper.Item></Stepper.Root>`
					: `<script>
	import { defineStepper } from ${JSON.stringify(entry)};
	const definition = defineStepper(${STEPS});
	const stepper = definition.useStepper();
</script>
<span>{stepper.current.id}{"Stepper" in definition}</span>`,
			);
			const outfile = page.replace(".svelte", ".mjs");
			await esbuild.build({
				entryPoints: [page],
				bundle: true,
				outfile,
				format: "esm",
				platform: "node",
				external: ["svelte", "svelte/*"],
				conditions: ["svelte", "production"],
				plugins: [sveltePlugin(require, "server")],
				logLevel: "silent",
			});
			const { render } = await import(pathToFileURL(require.resolve("svelte/server")));
			const { body } = render((await import(`${pathToFileURL(outfile)}?${Date.now()}`)).default);
			assert.match(body, full ? /stepper-trigger/ : /startfalse/);
		},
	},
];

const rows = [];
for (const binding of bindings) {
	const require = createRequire(`${root}/packages/${binding.name}/package.json`);
	const esbuild = createRequire(require.resolve("tsup"))("esbuild");
	const bundles = [];
	for (const name of [`@stepperize/${binding.name}`, `@stepperize/${binding.name}/headless`]) {
		const full = !name.endsWith("/headless");
		// Resolve the public exports to built files, including their shared chunks.
		const entry = binding.entry?.(name) ?? require.resolve(name);
		const result = await esbuild.build({
			entryPoints: [entry],
			bundle: true,
			write: false,
			minify: true,
			format: "esm",
			platform: "browser",
			target: "es2022",
			jsx: "automatic",
			external: binding.external,
			conditions: binding.conditions,
			alias: binding.alias,
			plugins: binding.plugins?.(require),
			legalComments: "none",
			logLevel: "error",
			metafile: true,
			define: { "process.env.NODE_ENV": '"production"' },
		});
		const code = result.outputFiles[0].contents;
		// What an app imports.
		const shown = name.replace("solid-v2", "solid/v2");
		bundles.push({ entry: shown, minified: code.length, gzip: gzipSync(code, { level: 9 }).length });
		if (!full)
			assert(!result.outputFiles[0].text.includes("stepper-trigger"), "Visual primitives leaked into headless");
		let definition;
		if (!binding.plugins && binding.importable !== false) {
			const { defineStepper } = await import(pathToFileURL(entry));
			definition = defineStepper([{ id: "start", title: "Start" }, { id: "finish" }]);
			if (binding.shape !== false) {
				assert.equal("Stepper" in definition, full, `${name}: only the full entry has primitives`);
			}
		}
		await binding.verify({
			require,
			esbuild,
			entry,
			definition,
			full,
			output: Object.values(result.metafile.outputs)[0],
			code: result.outputFiles[0].text,
		});
	}
	assert(
		bundles[1].gzip < bundles[0].gzip * 0.8,
		`${binding.name}: headless should save at least 20% gzip against the full entry`,
	);
	for (const bundle of bundles) {
		rows.push({
			Entry: bundle.entry,
			"Minified bytes": bundle.minified,
			"Gzip bytes": bundle.gzip,
			"Gzip KiB": (bundle.gzip / 1024).toFixed(2),
			"vs full": bundle === bundles[0] ? "baseline" : `✓ −${((1 - bundle.gzip / bundles[0].gzip) * 100).toFixed(1)}%`,
		});
	}
}
// The framework-less binding lives in core: its own entry, so the state machine stays free of DOM code.
{
	const require = createRequire(`${root}/packages/core/package.json`);
	const esbuild = createRequire(require.resolve("tsup"))("esbuild");
	const bundle = async (name) => {
		const result = await esbuild.build({
			entryPoints: [require.resolve(name)],
			bundle: true,
			write: false,
			minify: true,
			format: "esm",
			platform: "browser",
			target: "es2022",
			legalComments: "none",
			logLevel: "error",
			define: { "process.env.NODE_ENV": '"production"' },
		});
		return result.outputFiles[0];
	};
	const main = await bundle("@stepperize/core");
	assert(!/querySelector|ownerDocument|MutationObserver/.test(main.text), "DOM code leaked into the main core entry");
	const dom = await bundle("@stepperize/core/dom");
	const { bindStepper } = await import(pathToFileURL(require.resolve("@stepperize/core/dom")));
	assert.equal(typeof bindStepper, "function", "The DOM entry must be importable without a DOM");
	for (const [entry, file] of [
		["@stepperize/core", main],
		["@stepperize/core/dom", dom],
	]) {
		const gzip = gzipSync(file.contents, { level: 9 }).length;
		rows.push({
			Entry: entry,
			"Minified bytes": file.contents.length,
			"Gzip bytes": gzip,
			"Gzip KiB": (gzip / 1024).toFixed(2),
			"vs full": entry.endsWith("/dom") ? "bindStepper, without the flow" : "the state machine",
		});
	}
}
console.log("\nBuilt public entries + core · framework external · ES2022 · minified · gzip level 9\n");
// biome-ignore lint/suspicious/noConsole: This is the user-facing bundle report.
console.table(rows);
console.log("✓ Public exports, shared chunks, SSR and headless size budget verified.\n");
