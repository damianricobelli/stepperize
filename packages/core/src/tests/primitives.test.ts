import { describe, expect, it, vi } from "vitest";
import {
	checkRoot,
	contentAttrs,
	descriptionAttrs,
	descriptionId,
	itemAttrs,
	itemBits,
	itemValue,
	listAttrs,
	MESSAGES,
	navAttrs,
	navBits,
	navIdle,
	panelId,
	rootAttrs,
	statusBits,
	statuses,
	statusId,
	triggerAttrs,
	triggerId,
	type Ui,
} from "../primitives";
import { createStepper } from "../stepper";

const steps = [{ id: "a", title: "A" }, { id: "b", title: "B" }, { id: "c" }] as const;
const tabs: Ui = { id: "x-", orientation: "horizontal", tabs: true, triggers: true };
const list: Ui = { ...tabs, tabs: false };

describe("ids", () => {
	it("keep whitespace out of ids, so aria-controls stays one reference", () => {
		const ui: Ui = { id: "x-", orientation: "horizontal", tabs: true, triggers: true };
		expect(panelId(ui, "my step")).toBe("x-panel-my%20step");
		expect(triggerId(ui, "my%20step")).not.toBe(triggerId(ui, "my step"));
		expect(panelId(ui, "plain")).toBe("x-panel-plain");
	});
});

describe("primitives", () => {
	it("packs what an item shows into one comparable number", async () => {
		const flow = createStepper(steps, { linear: true });
		const item = (id: "a" | "b" | "c") => itemValue(steps[0], 0, itemBits(flow.get(), id));
		expect(item("a")).toMatchObject({ state: "current", disabled: false, invalid: false, pending: false });
		expect(item("b")).toMatchObject({ state: "pending", disabled: true });
		const before = itemBits(flow.get(), "c");
		flow.setData("a", 1);
		expect(itemBits(flow.get(), "c")).toBe(before);
		await flow.next();
		expect(item("a")).toMatchObject({ state: "complete", disabled: false });
	});

	it("a trigger is a tab in a tablist and a step button otherwise", () => {
		const flow = createStepper(steps);
		const current = itemValue(steps[0], 0, itemBits(flow.get(), "a"));
		const other = itemValue(steps[1], 1, itemBits(flow.get(), "b"));
		expect(triggerAttrs(tabs, current, false, 3)).toMatchObject({
			id: triggerId(tabs, "a"),
			role: "tab",
			tabindex: 0,
			"aria-selected": "true",
			"aria-controls": panelId(tabs, "a"),
			"aria-posinset": 1,
			"aria-setsize": 3,
		});
		expect(triggerAttrs(tabs, other, false, 3)).toMatchObject({ tabindex: -1, "aria-selected": "false" });
		// The current tab is also the current step; the others describe their status.
		expect(triggerAttrs(tabs, current, false, 3)["aria-current"]).toBe("step");
		expect(triggerAttrs(tabs, other, false, 3)["aria-current"]).toBeUndefined();
		const plain = triggerAttrs(list, current, false, 3);
		expect([plain.role, plain["aria-current"], plain.tabindex]).toEqual([undefined, "step", undefined]);
		expect(itemAttrs(current, true).role).toBe("presentation");
		expect(itemAttrs(current, false).role).toBeUndefined();
	});

	it("a pending move sets aria-disabled without disabling natively", () => {
		const pending = { ...itemValue(steps[1], 1, 0), pending: true, disabled: true };
		expect(triggerAttrs(tabs, pending, false, 3)).toMatchObject({ disabled: undefined, "aria-disabled": "true" });
		expect(triggerAttrs(tabs, pending, true, 3)).toMatchObject({ disabled: true, "aria-disabled": "true" });
	});

	it("a panel is a tabpanel named by its tab, or a group named by the step title", () => {
		expect(contentAttrs(tabs, steps[0], true)).toMatchObject({
			role: "tabpanel",
			"aria-labelledby": triggerId(tabs, "a"),
			tabindex: 0,
			hidden: undefined,
		});
		expect(contentAttrs(list, steps[0], false)).toMatchObject({
			role: "group",
			"aria-label": "A",
			"aria-labelledby": undefined,
			tabindex: -1,
			hidden: true,
		});
		// Without a title there is nothing else to name it by.
		expect(contentAttrs(list, steps[2], true)["aria-labelledby"]).toBe(triggerId(list, "c"));
	});

	it("Next and Prev follow the edges, a running move and a finished flow", async () => {
		const flow = createStepper(steps, { snapshot: { step: "c" } });
		expect(navAttrs("prev", navBits(createStepper(steps).get(), "prev"), false).disabled).toBe(true);
		expect(navAttrs("prev", navBits(flow.get(), "prev"), false).disabled).toBeUndefined();
		expect(navIdle(navBits(flow.get(), "next"))).toBe(false);
		await flow.next();
		const done = navBits(flow.get(), "next");
		expect(navIdle(done)).toBe(true);
		expect(navAttrs("next", done, false)).toMatchObject({ disabled: undefined, "aria-disabled": "true" });
		expect(rootAttrs("vertical", statusBits(flow.get()))).toMatchObject({
			"data-orientation": "vertical",
			"data-finished": "",
			"aria-busy": undefined,
		});
	});
});

describe("accessibility", () => {
	const flow = createStepper(steps);
	const current = itemValue(steps[0], 0, itemBits(flow.get(), "a"));
	const other = itemValue(steps[1], 1, itemBits(flow.get(), "b"));

	it("triggers point at their description and their status; the current step has none", async () => {
		expect(triggerAttrs(tabs, current, false, 3)["aria-describedby"]).toBe(descriptionId(tabs, "a"));
		// Without a Description on the page, the current step has nothing to point at.
		expect(triggerAttrs(tabs, current, false, 3, false)["aria-describedby"]).toBeUndefined();
		expect(triggerAttrs(tabs, other, false, 3, false)["aria-describedby"]).toBe(statusId(tabs, "pending"));
		expect(triggerAttrs(tabs, other, false, 3)["aria-describedby"]).toBe(
			`${descriptionId(tabs, "b")} ${statusId(tabs, "pending")}`,
		);
		const done = { ...other, state: "complete" as const, invalid: true };
		expect(triggerAttrs(list, done, false, 3)["aria-describedby"]).toBe(
			`${descriptionId(list, "b")} ${statusId(list, "complete")} ${statusId(list, "invalid")}`,
		);
	});

	it("the status texts default to English and take the page's words", () => {
		expect(statuses(tabs).map((status) => status.text)).toEqual([
			MESSAGES.complete,
			MESSAGES.pending,
			MESSAGES.invalid,
		]);
		expect(statuses(tabs, { pending: "Sin completar" })).toContainEqual({
			id: statusId(tabs, "pending"),
			text: "Sin completar",
		});
	});

	it("a description is hidden only inside its trigger", () => {
		expect(descriptionAttrs(tabs, "a", true)).toEqual({ id: descriptionId(tabs, "a"), "aria-hidden": "true" });
		expect(descriptionAttrs(tabs, "a", false)["aria-hidden"]).toBeUndefined();
	});

	it("a tablist repeats the root's name; a plain list does not", () => {
		expect(listAttrs(tabs, "horizontal")["aria-label"]).toBe("Stepper");
		expect(listAttrs({ ...tabs, label: "Sign up" }, "horizontal")["aria-label"]).toBe("Sign up");
		expect(listAttrs({ ...tabs, labelledby: "h" }, "horizontal")).toMatchObject({
			"aria-label": undefined,
			"aria-labelledby": "h",
		});
		expect(listAttrs(list, "horizontal")["aria-label"]).toBeUndefined();
	});

	it("items without triggers carry the current step and the status", () => {
		const display: Ui = { ...list, triggers: false };
		expect(itemAttrs(current, false, display)["aria-current"]).toBe("step");
		expect(itemAttrs(other, false, display)["aria-describedby"]).toBe(statusId(display, "pending"));
		expect(itemAttrs(current, false, list)["aria-current"]).toBeUndefined();
		expect(itemAttrs(other, false, list)["aria-describedby"]).toBeUndefined();
	});

	it("inactive panels are inert", () => {
		expect(contentAttrs(tabs, steps[0], false).inert).toBe(true);
		expect(contentAttrs(tabs, steps[0], true).inert).toBeUndefined();
	});

	it("warns once about a root without a name of its own", () => {
		const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
		const node = (attributes: Record<string, string>) =>
			({
				hasAttribute: (name: string) => name in attributes,
				getAttribute: (name: string) => attributes[name] ?? null,
			}) as unknown as Element;
		checkRoot(node({ "aria-label": "Sign up" }));
		checkRoot(node({ "aria-label": "Stepper", "aria-labelledby": "h" }));
		expect(spy).not.toHaveBeenCalled();
		checkRoot(node({ "aria-label": "Stepper" }));
		expect(spy.mock.calls[0]?.[0]).toContain("SZ006");
		spy.mockRestore();
	});
});
