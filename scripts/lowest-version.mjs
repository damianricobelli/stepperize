import { execFileSync } from "node:child_process";

const parts = (version) => version.split(/[.+-]/).slice(0, 3).map(Number);

/**
 * `npm view <args> --json`, parsed. The registry sometimes leaves a request hanging
 * (EIDLETIMEOUT after minutes) or drops it: each try gets a minute, and a failed one is
 * retried twice, after 5 and 10 seconds, so a network blip does not fail a CI job.
 * An empty answer, which npm gives when nothing matches, is `fallback`.
 */
export function npmView(args, fallback) {
	const tries = 3;
	for (let attempt = 1; ; attempt++) {
		try {
			const output = execFileSync("npm", ["view", ...args, "--json"], {
				encoding: "utf8",
				stdio: ["ignore", "pipe", "pipe"],
				timeout: 60_000,
			});
			return output ? JSON.parse(output) : fallback;
		} catch (error) {
			if (attempt === tries) throw error;
			console.log(`npm view ${args.join(" ")} failed (try ${attempt} of ${tries}), retrying`);
			Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt * 5_000);
		}
	}
}

/** The lowest published version of `name` that `range` allows, as the registry resolves it. */
export function lowest(name, range) {
	const found = npmView([`${name}@${range}`, "version"], []);
	const versions = [found].flat().sort((a, b) => {
		const [x, y] = [parts(a), parts(b)];
		return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
	});
	if (versions.length === 0) throw new Error(`No published version of ${name} matches "${range}"`);
	return versions[0];
}
