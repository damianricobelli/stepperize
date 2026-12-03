import { tick } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-svelte";
import Full from "./fixtures/Full.svelte";

// A file of its own: a warning is printed once per page, and other files render unnamed Roots.
afterEach(cleanup);

async function warnings(props: Record<string, unknown>) {
	const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
	await render(Full, { props });
	await tick();
	const seen = warn.mock.calls.map((call) => String(call[0]));
	warn.mockRestore();
	return seen;
}

it("says nothing about a root named by aria-label or aria-labelledby", async () => {
	expect((await warnings({ "aria-label": "Sign up" })).some((message) => message.includes("SZ006"))).toBe(false);
	expect((await warnings({ "aria-labelledby": "nowhere" })).some((message) => message.includes("SZ006"))).toBe(false);
});

it("warns in development when the root has no name of its own", async () => {
	const seen = await warnings({});
	expect(seen.some((message) => message.includes("SZ006") && message.includes("errors#sz006"))).toBe(true);
});
