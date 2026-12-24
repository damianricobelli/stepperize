import { cpSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Solid 2 has other imports and other primitives, so its binding is a package of its own
// (`packages/solid-v2`, never published). Its build ships in this one as `@stepperize/solid/v2`.
// After tsup, not from its config: tsup clears the declarations it finds in `dist` while it runs.
const from = fileURLToPath(new URL("node_modules/@stepperize/solid-v2/dist", import.meta.url));
const to = fileURLToPath(new URL("dist/v2", import.meta.url));
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
// A release must not go out without it, or without its types.
for (const file of ["index.js", "index.d.ts", "headless.js", "headless.d.ts"]) {
	if (!existsSync(`${to}/${file}`)) throw new Error(`Missing dist/v2/${file}: build @stepperize/solid-v2 first.`);
}
