import { flushSync } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-svelte";
import OwnItems from "./fixtures/OwnItems.svelte";
import Path from "./fixtures/Path.svelte";
import type { Api } from "./fixtures/signup";

afterEach(cleanup);

const names = (node: ParentNode) =>
	Array.from(node.querySelectorAll<HTMLElement>('[data-component="stepper-trigger"]'))
		.filter((trigger) => !trigger.closest("[hidden]"))
		.map((trigger) => trigger.textContent?.trim());

async function mount() {
	let api!: Api;
	let login!: (value: boolean) => void;
	const rendered = vi.fn();
	const { container } = await render(Path, {
		props: {
			rendered,
			ready: (stepper, set) => {
				api = stepper;
				login = set;
			},
		},
	});
	return { api, login, rendered, container };
}

it("the list shows the path, numbered, and follows the data and the state its conditions read", async () => {
	const { api, login, container } = await mount();
	expect(names(container)).toEqual(["1 Account", "2 Payment"]);
	api.setData("account", { type: "team" });
	flushSync();
	expect(names(container)).toEqual(["1 Account", "2 Team", "3 Payment"]);
	login(true);
	flushSync();
	expect(names(container)).toEqual(["1 Login", "2 Account", "3 Team", "4 Payment"]);
	const last = container.querySelector('[data-step="payment"][role="tab"]');
	expect([last?.getAttribute("aria-posinset"), last?.getAttribute("aria-setsize")]).toEqual(["4", "4"]);
});

it("useStep reads and moves its own step, and only runs for it", async () => {
	const { api, rendered, container } = await mount();
	const submit = () => {
		container.querySelector("form")?.requestSubmit();
		flushSync();
	};
	submit();
	expect(container.querySelector("p")?.textContent).toBe("Pick one");
	rendered.mockClear();
	api.setData("payment", 1);
	flushSync();
	expect(rendered).not.toHaveBeenCalled();
	api.setData("account", { type: "team" });
	flushSync();
	expect(container.querySelector("output")?.textContent).toBe("team");
	submit();
	expect(api.current.id).toBe("team");
	await expect(api.step("account").next({ type: "personal" })).resolves.toMatchObject({ reason: "inactive" });
});

it("items you write for steps the path skips are hidden, and the arrow keys pass over them", async () => {
	const { container } = await render(OwnItems);
	const tab = (id: string) => container.querySelector<HTMLElement>(`[data-step="${id}"][role="tab"]`);
	expect(names(container)).toEqual(["Account", "Payment"]);
	expect(tab("payment")?.getAttribute("aria-posinset")).toBe("2");
	tab("account")?.focus();
	await userEvent.keyboard("{ArrowRight}");
	expect(document.activeElement).toBe(tab("payment"));
	await userEvent.keyboard("{ArrowLeft}");
	expect(document.activeElement).toBe(tab("account"));
});
