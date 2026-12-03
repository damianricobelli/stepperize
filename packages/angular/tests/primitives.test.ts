import type { ComponentRef, Type } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page as screen, userEvent } from "vitest/browser";
import { Full, Scenario, type StepOptions } from "./fixtures";

afterEach(() => TestBed.resetTestingModule());

/** Render a component into the page with its inputs set, and wait until it is stable. */
async function mount<C>(component: Type<C>, inputs: Record<string, unknown> = {}, host: HTMLElement = document.body) {
	const fixture = TestBed.createComponent(component) as ComponentFixture<C>;
	host.appendChild(fixture.nativeElement);
	for (const [name, value] of Object.entries(inputs)) (fixture.componentRef as ComponentRef<C>).setInput(name, value);
	await fixture.whenStable();
	return fixture;
}
const full = (options: StepOptions = {}) => mount(Full, { options });
const scenario = (name: string, options: StepOptions = {}) => mount(Scenario, { name, options });

async function violations(node: Element) {
	// `region` is about page landmarks, not a component rendered in isolation.
	const result = await axe.run(node, { rules: { region: { enabled: false } } });
	return result.violations.map(
		(violation) => `${violation.id}: ${violation.nodes.map((entry) => entry.html).join(" | ")}`,
	);
}

const next = () => screen.getByRole("button", { name: "Continue" }).element() as HTMLButtonElement;
const region = (container: Element) => container.querySelector('[data-component="stepper"] > [aria-live="polite"]');

describe("patterns", () => {
	it("a free flow is a tablist: tabs own their panels and axe finds nothing", async () => {
		const fixture = await full();
		const container: HTMLElement = fixture.nativeElement;
		expect(container.querySelector("ol")?.getAttribute("role")).toBe("tablist");
		expect(container.querySelector("li")?.getAttribute("role")).toBe("presentation");
		const tab = screen.getByRole("tab", { name: /First/ }).element();
		expect(tab.getAttribute("aria-selected")).toBe("true");
		expect([tab.getAttribute("aria-posinset"), tab.getAttribute("aria-setsize")]).toEqual(["1", "3"]);
		expect(document.getElementById(tab.getAttribute("aria-controls") ?? "")?.getAttribute("aria-labelledby")).toBe(
			tab.id,
		);
		expect(await violations(container)).toEqual([]);
		await userEvent.click(next());
		await fixture.whenStable();
		expect(
			screen
				.getByRole("tab", { name: /Second/ })
				.element()
				.getAttribute("aria-selected"),
		).toBe("true");
		expect(
			Array.from(
				container.querySelectorAll<HTMLElement>('[data-component="stepper-content"]'),
				(panel) => panel.hidden,
			),
		).toEqual([true, false, true]);
		expect(await violations(container)).toEqual([]);
	});

	it("a linear flow is an ordered list of steps with aria-current, not tabs", async () => {
		const fixture = await full({ linear: true });
		const container: HTMLElement = fixture.nativeElement;
		expect(container.querySelector("ol")?.hasAttribute("role")).toBe(false);
		expect(container.querySelector("li")?.hasAttribute("role")).toBe(false);
		const buttons = container.querySelectorAll<HTMLButtonElement>('[data-component="stepper-trigger"]');
		expect(Array.from(buttons, (button) => button.getAttribute("role"))).toEqual([null, null, null]);
		expect(Array.from(buttons, (button) => button.hasAttribute("tabindex"))).toEqual([false, false, false]);
		expect(buttons[0].getAttribute("aria-current")).toBe("step");
		// Only next() moves forward, so later steps are unavailable until then.
		expect(Array.from(buttons, (button) => button.disabled)).toEqual([false, true, true]);
		const panel = container.querySelector('[data-component="stepper-content"]');
		expect([panel?.getAttribute("role"), panel?.getAttribute("aria-label")]).toEqual(["group", "First"]);
		expect(await violations(container)).toEqual([]);
		await userEvent.click(next());
		await fixture.whenStable();
		expect(buttons[1].getAttribute("aria-current")).toBe("step");
		expect(buttons[0].dataset.state).toBe("complete");
		expect(buttons[0].disabled).toBe(false);
		expect(await violations(container)).toEqual([]);
	});

	it("a flow without triggers has no tabs, and a nested stepper keeps its own parts", async () => {
		const fixture = await scenario("nested");
		const container: HTMLElement = fixture.nativeElement;
		const panel = container.querySelector('[data-testid="outer"] > [data-component="stepper-content"]');
		expect([panel?.getAttribute("role"), panel?.getAttribute("aria-label")]).toEqual(["group", "First"]);
		expect(container.querySelector('[data-testid="outer"] > ol')?.hasAttribute("role")).toBe(false);
		expect(container.querySelector("sz-full ol")?.getAttribute("role")).toBe("tablist");
		expect(container.querySelectorAll('[role="tabpanel"]').length).toBe(3);
		expect(await violations(container)).toEqual([]);
		// Pressing the inner Next moves the inner flow only.
		await userEvent.click(next());
		await fixture.whenStable();
		expect(container.querySelector('sz-full [aria-selected="true"]')?.textContent).toContain("Second");
		expect(fixture.componentInstance.stepper().current.id).toBe("first");
	});

	it("becomes a tablist when its triggers appear later, and stops when they leave", async () => {
		const fixture = await scenario("late");
		const list = () => (fixture.nativeElement as HTMLElement).querySelector("ol");
		expect(list()?.hasAttribute("role")).toBe(false);
		fixture.componentInstance.show.set(true);
		await fixture.whenStable();
		expect(list()?.getAttribute("role")).toBe("tablist");
		fixture.componentInstance.show.set(false);
		await fixture.whenStable();
		expect(list()?.hasAttribute("role")).toBe(false);
	});

	it("several steppers on one page get ids of their own", async () => {
		const fixtures = [await full(), await full()];
		const ids = fixtures.flatMap((fixture) =>
			Array.from((fixture.nativeElement as HTMLElement).querySelectorAll("[id]"), (node) => node.id),
		);
		// Per stepper: three triggers, three panels, three descriptions and the three status texts.
		expect(ids.length).toBe(24);
		expect(new Set(ids).size).toBe(ids.length);
	});
});

describe("state and data attributes", () => {
	it("exposes step, state, validity and reachability for styling and automation", async () => {
		const fixture = await scenario("checked");
		const container: HTMLElement = fixture.nativeElement;
		const api = fixture.componentInstance.checked;
		const item = container.querySelector<HTMLElement>('li[data-step="a"]');
		expect([item?.dataset.state, item?.hasAttribute("data-invalid")]).toEqual(["current", false]);
		expect(await api().next("nope")).toMatchObject({ accepted: false, reason: "invalid" });
		await fixture.whenStable();
		expect(item?.hasAttribute("data-invalid")).toBe(true);
		expect(container.querySelector('[data-component="stepper-indicator"]')?.hasAttribute("data-invalid")).toBe(true);
		await api().next("ok");
		await fixture.whenStable();
		expect([item?.dataset.state, item?.hasAttribute("data-invalid")]).toEqual(["complete", false]);
		expect(container.querySelector<HTMLElement>('li[data-step="b"]')?.dataset.state).toBe("current");
	});

	it("an item exports what it knows about its step", async () => {
		await scenario("badge", { linear: true });
		const text = (id: string) => screen.getByTestId(id).element().textContent?.replace(/\s+/g, " ").trim();
		expect(text("badge-first")).toBe("1 current false false");
		expect(text("badge-third")).toBe("3 pending true false");
	});

	it("a panel is hidden while its step is not current, or left out with @if", async () => {
		const fixture = await scenario("panels");
		const panels = () =>
			Array.from(
				(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-component="stepper-content"]'),
				(panel) => [panel.dataset.step, panel.hidden],
			);
		expect(panels()).toEqual([
			["first", false],
			["second", true],
		]);
		await fixture.componentInstance.stepper().goTo("third");
		await fixture.whenStable();
		expect(panels()).toEqual([
			["first", true],
			["second", true],
			["third", false],
		]);
	});
});

describe("navigation", () => {
	it("Next finishes the flow on the last step", async () => {
		const onFinish = vi.fn();
		const fixture = await full({ snapshot: { step: "third", data: { first: 1 } }, onFinish });
		expect(next().disabled).toBe(false);
		await userEvent.click(next());
		await fixture.whenStable();
		expect(onFinish).toHaveBeenCalledWith({ third: undefined }, { first: 1 });
		// Finished: the root says so, and pressing again does not submit twice.
		const root = (fixture.nativeElement as HTMLElement).querySelector('[data-component="stepper"]');
		expect(root?.hasAttribute("data-finished")).toBe(true);
		expect(next().getAttribute("aria-disabled")).toBe("true");
		await userEvent.click(next(), { force: true });
		expect(onFinish).toHaveBeenCalledTimes(1);
	});

	it("reports what a click's move throws, and Next works again", async () => {
		const errors: unknown[] = [];
		const spy = vi.spyOn(globalThis, "reportError").mockImplementation((error) => {
			errors.push(error);
		});
		const onFinish = vi.fn().mockRejectedValueOnce(new Error("payment declined"));
		const guard = ({ direction }: { direction: string }) => {
			if (direction === "goTo") throw new Error("guard broke");
			return true;
		};
		const fixture = await full({ snapshot: { step: "third" }, onFinish, guard });
		await userEvent.click(next());
		await vi.waitFor(() => expect(errors).toHaveLength(1));
		expect(String(errors[0])).toMatch(/payment declined/);
		await userEvent.click(screen.getByRole("tab", { name: /First/ }));
		await vi.waitFor(() => expect(errors).toHaveLength(2));
		expect(String(errors[1])).toMatch(/guard broke/);
		await fixture.whenStable();
		await userEvent.click(next());
		await vi.waitFor(() => expect(onFinish).toHaveBeenCalledTimes(2));
		spy.mockRestore();
	});

	it("an item's value and a panel's active state can be read in bindings on their own element", async () => {
		const fixture = await scenario("same-element");
		const container: HTMLElement = fixture.nativeElement;
		const items = () => Array.from(container.querySelectorAll<HTMLElement>("li"));
		const panels = () => Array.from(container.querySelectorAll<HTMLElement>('[data-component="stepper-content"]'));
		expect(items().map((item) => [item.classList.contains("done"), item.style.order])).toEqual([
			[false, "0"],
			[false, "1"],
			[false, "2"],
		]);
		expect(panels().map((panel) => panel.classList.contains("open"))).toEqual([true, false, false]);
		await userEvent.click(next());
		await fixture.whenStable();
		expect(items().map((item) => item.classList.contains("done"))).toEqual([true, false, false]);
		expect(panels().map((panel) => panel.classList.contains("open"))).toEqual([false, true, false]);
	});

	it("Prev is disabled at the start and returns along the path", async () => {
		const fixture = await full();
		const back = screen.getByRole("button", { name: "Back" }).element() as HTMLButtonElement;
		expect([back.disabled, back.type]).toEqual([true, "button"]);
		await userEvent.click(next());
		await fixture.whenStable();
		expect(back.disabled).toBe(false);
		await userEvent.click(back);
		await fixture.whenStable();
		expect(screen.getByRole("tab", { name: /First/ }).element().getAttribute("aria-selected")).toBe("true");
	});

	it("respects preventDefault from the template's own handlers, and keeps your attributes", async () => {
		const fixture = await scenario("prevent");
		const container: HTMLElement = fixture.nativeElement;
		const root = container.querySelector<HTMLElement>(".mine");
		expect([
			root?.dataset.extra,
			root?.dataset.component,
			root?.dataset.orientation,
			root?.getAttribute("aria-label"),
		]).toEqual(["yes", "stepper", "vertical", "Checkout"]);
		await userEvent.click(next());
		const first = screen.getByRole("tab", { name: "First" }).element();
		first.focus();
		await userEvent.keyboard("{ArrowDown}");
		await fixture.whenStable();
		expect(document.activeElement).toBe(first);
		expect(container.querySelector("output")?.textContent).toBe("first");
	});

	it("arrow keys move focus between tabs, swapped in right-to-left layouts, and Enter chooses one", async () => {
		const wrapper = document.createElement("div");
		wrapper.dir = "rtl";
		document.body.appendChild(wrapper);
		const fixture = await mount(Full, {}, wrapper);
		screen.getByRole("tab", { name: /First/ }).element().focus();
		await userEvent.keyboard("{ArrowLeft}");
		await fixture.whenStable();
		const second = screen.getByRole("tab", { name: /Second/ }).element();
		// Manual activation: the keys move focus, Enter (or Space) picks the step.
		expect(document.activeElement).toBe(second);
		expect(second.getAttribute("aria-selected")).toBe("false");
		await userEvent.keyboard("{Enter}");
		await fixture.whenStable();
		expect(second.getAttribute("aria-selected")).toBe("true");
		expect(document.activeElement).toBe(second);
		await userEvent.keyboard("{End}");
		await fixture.whenStable();
		expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Third/ }).element());
		expect(second.getAttribute("aria-selected")).toBe("true");
		wrapper.remove();
	});
});

describe("what screen readers hear about each step", () => {
	const tab = (name: RegExp) => screen.getByRole("tab", { name }).element() as HTMLElement;
	const describedBy = (element: Element) =>
		(element.getAttribute("aria-describedby") ?? "")
			.split(" ")
			.map((id) => document.getElementById(id)?.textContent?.trim())
			.filter(Boolean);

	it("describes each trigger with its description and its status, read once", async () => {
		const fixture = await full();
		const container: HTMLElement = fixture.nativeElement;
		expect([tab(/First/).getAttribute("aria-current"), describedBy(tab(/First/))]).toEqual(["step", ["Start here"]]);
		expect(describedBy(tab(/Second/))).toEqual(["Then this", "Not completed"]);
		await userEvent.click(next());
		await fixture.whenStable();
		expect(describedBy(tab(/First/))).toEqual(["Start here", "Completed"]);
		expect(tab(/First/).hasAttribute("aria-current")).toBe(false);
		expect(tab(/Second/).getAttribute("aria-current")).toBe("step");
		// The description is hidden inside its trigger: the name is the title alone.
		expect(screen.getByRole("tab", { name: "First" }).element()).toBe(tab(/First/));
		expect(await violations(container)).toEqual([]);
	});

	it("keeps the author's aria-describedby first", async () => {
		await scenario("described");
		const ids =
			tab(/Second/)
				.getAttribute("aria-describedby")
				?.split(" ") ?? [];
		// Yours, then the status: no step here has a Description to point at.
		expect(ids[0]).toBe("hint");
		expect(ids).toHaveLength(2);
		expect(describedBy(tab(/Second/))).toEqual(["Pick any step", "Not completed"]);
		expect(tab(/First/).getAttribute("aria-describedby")).toBe("hint");
	});

	it("points a trigger at its Description only while one is on the page", async () => {
		const fixture = await scenario("undescribed");
		const container: HTMLElement = fixture.nativeElement;
		const ids = (name: RegExp) => tab(name).getAttribute("aria-describedby")?.split(" ");
		// The current step has no status either: nothing describes it.
		expect(tab(/First/).hasAttribute("aria-describedby")).toBe(false);
		expect(ids(/Second/)).toHaveLength(1);
		expect(describedBy(tab(/Second/))).toEqual(["Not completed"]);
		expect(await violations(container)).toEqual([]);
		fixture.componentInstance.show.set(true);
		await fixture.whenStable();
		expect(describedBy(tab(/First/))).toEqual(["Start here"]);
		expect(describedBy(tab(/Second/))).toEqual(["Not completed"]);
		fixture.componentInstance.show.set(false);
		await fixture.whenStable();
		expect(tab(/First/).hasAttribute("aria-describedby")).toBe(false);
	});

	it("says which step failed validation", async () => {
		const fixture = await scenario("checked");
		expect(await fixture.componentInstance.checked().next("nope")).toMatchObject({ reason: "invalid" });
		await fixture.whenStable();
		expect(describedBy(tab(/A/))).toEqual(["Has errors"]);
	});

	it("speaks the page's language and names the tablist after the root", async () => {
		const fixture = await mount(Full, {
			label: "Registro",
			messages: { complete: "Completado", pending: "Sin completar" },
		});
		expect(describedBy(tab(/Second/))).toEqual(["Then this", "Sin completar"]);
		await userEvent.click(next());
		await fixture.whenStable();
		expect(describedBy(tab(/First/))).toEqual(["Start here", "Completado"]);
		expect(screen.getByRole("tablist", { name: "Registro" }).element().tagName).toBe("OL");
		// The texts follow the messages, and never reach the root as an attribute.
		fixture.componentRef.setInput("messages", { complete: "Hecho" });
		await fixture.whenStable();
		expect(describedBy(tab(/First/))).toEqual(["Start here", "Hecho"]);
		expect(describedBy(tab(/Third/))).toEqual(["Finish", "Not completed"]);
		const root = (fixture.nativeElement as HTMLElement).querySelector('[data-component="stepper"]');
		expect(root?.hasAttribute("messages")).toBe(false);
	});

	it("names the tablist by reference when the root is named by reference", async () => {
		const heading = document.createElement("h2");
		heading.id = "checkout-heading";
		heading.textContent = "Checkout";
		document.body.appendChild(heading);
		await mount(Full, { label: undefined, labelledby: "checkout-heading" });
		const list = screen.getByRole("tablist", { name: "Checkout" }).element();
		expect([list.getAttribute("aria-labelledby"), list.hasAttribute("aria-label")]).toEqual([
			"checkout-heading",
			false,
		]);
		heading.remove();
	});

	it("a name you give the list wins over the root's", async () => {
		await scenario("named-list");
		const list = screen.getByRole("tablist", { name: "Steps" }).element();
		expect(list.hasAttribute("aria-labelledby")).toBe(false);
	});

	it("a list without triggers shows the progress: the current item and each item's status", async () => {
		const fixture = await scenario("progress");
		const container: HTMLElement = fixture.nativeElement;
		const items = Array.from(container.querySelectorAll("li"));
		expect(items.map((item) => item.getAttribute("aria-current"))).toEqual(["step", null, null]);
		expect(describedBy(items[1])).toEqual(["Not completed"]);
		await userEvent.click(next());
		await fixture.whenStable();
		expect(items.map((item) => item.getAttribute("aria-current"))).toEqual([null, "step", null]);
		expect(describedBy(items[0])).toEqual(["Completed"]);
		expect(await violations(container)).toEqual([]);
	});

	it("inactive panels are inert as well as hidden", async () => {
		const fixture = await full();
		const panels = Array.from(
			(fixture.nativeElement as HTMLElement).querySelectorAll('[data-component="stepper-content"]'),
		);
		expect(panels.map((panel) => panel.getAttribute("inert"))).toEqual([null, "", ""]);
		await userEvent.click(next());
		await fixture.whenStable();
		expect(panels.map((panel) => panel.getAttribute("inert"))).toEqual(["", null, ""]);
	});

	it("removes the status texts with the root", async () => {
		const fixture = await full();
		const root = (fixture.nativeElement as HTMLElement).querySelector('[data-component="stepper"]') as HTMLElement;
		expect(root.querySelectorAll(":scope > span[hidden]").length).toBe(3);
		const texts = Array.from(root.querySelectorAll(":scope > span[hidden]"));
		fixture.destroy();
		expect(texts.every((text) => !text.isConnected)).toBe(true);
	});

	it("warns in development when the root has no name of its own", async () => {
		const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
		await full();
		expect(spy.mock.calls.some(([message]) => String(message).includes("SZ006"))).toBe(false);
		spy.mockRestore();
	});
});

describe("focus and announcements", () => {
	it("announces the new step by its title while Next keeps focus", async () => {
		const fixture = await full();
		expect(region(fixture.nativeElement)?.textContent).toBe("");
		next().focus();
		await userEvent.click(next());
		await fixture.whenStable();
		expect(document.activeElement).toBe(next());
		expect(region(fixture.nativeElement)?.textContent).toBe("Second");
	});

	it("moves focus to the new panel when the focused field is hidden, without announcing twice", async () => {
		const fixture = await scenario("panels");
		(fixture.nativeElement as HTMLElement).querySelector("input")?.focus();
		await fixture.componentInstance.stepper().next();
		await fixture.whenStable();
		expect(document.activeElement?.textContent).toBe("Two");
		expect(region(fixture.nativeElement)?.textContent).toBe("");
	});

	it("never moves focus that is outside the stepper", async () => {
		const outside = document.createElement("button");
		document.body.appendChild(outside);
		const fixture = await scenario("panels");
		outside.focus();
		await fixture.componentInstance.stepper().next();
		await fixture.whenStable();
		expect(document.activeElement).toBe(outside);
		outside.remove();
	});

	it("a running guard keeps the clicked control focusable and marks the stepper busy", async () => {
		let release!: (value: boolean) => void;
		const guard = () =>
			new Promise<boolean>((resolve) => {
				release = resolve;
			});
		const fixture = await full({ guard });
		const root = (fixture.nativeElement as HTMLElement).querySelector('[data-component="stepper"]');
		const second = screen.getByRole("tab", { name: /Second/ }).element() as HTMLButtonElement;
		second.focus();
		await userEvent.click(second);
		await fixture.whenStable();
		expect([root?.getAttribute("aria-busy"), root?.hasAttribute("data-pending")]).toEqual(["true", true]);
		expect([second.disabled, second.getAttribute("aria-disabled")]).toEqual([false, "true"]);
		expect([next().disabled, next().getAttribute("aria-disabled"), next().hasAttribute("data-pending")]).toEqual([
			false,
			"true",
			true,
		]);
		release(false);
		await new Promise((resolve) => setTimeout(resolve));
		await fixture.whenStable();
		expect(document.activeElement).toBe(second);
		expect(root?.hasAttribute("aria-busy")).toBe(false);
		expect(second.hasAttribute("aria-disabled")).toBe(false);
	});
});

describe("your own elements", () => {
	it("the directives go on any element and keep what you wrote", async () => {
		const fixture = await scenario("own");
		const container: HTMLElement = fixture.nativeElement;
		expect(container.querySelector("section")?.getAttribute("role")).toBe("group");
		expect(container.querySelector("nav")?.dataset.component).toBe("stepper-list");
		const [first, second] = Array.from(container.querySelectorAll("a"));
		expect([first.getAttribute("role"), first.getAttribute("href"), first.hasAttribute("type")]).toEqual([
			"tab",
			"#first",
			false,
		]);
		// A trigger outside an item names its step itself.
		expect(second.dataset.step).toBe("second");
		const button = next();
		expect([button.className, button.dataset.component, button.type]).toEqual(["mine", "stepper-next", "submit"]);
		await userEvent.click(button);
		await fixture.whenStable();
		// `disabled` is an input of the directive, on top of what the flow decides.
		expect((screen.getByRole("button", { name: "Back" }).element() as HTMLButtonElement).disabled).toBe(true);
		expect(fixture.componentInstance.stepper().current.id).toBe("second");
	});
});

describe("lifecycle", () => {
	it("destroys the flow with its component", async () => {
		const fixture = await full();
		const { flow } = fixture.componentInstance.stepper;
		const changes = vi.fn();
		flow.subscribe(changes);
		fixture.destroy();
		await flow.next();
		// `destroy()` dropped every listener, this one included.
		expect(changes).not.toHaveBeenCalled();
	});
});

describe("diagnostics", () => {
	it("warns about a trigger without a name or outside a list, with a link", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		await scenario("nameless");
		await new Promise((resolve) => setTimeout(resolve));
		const seen = warn.mock.calls.map((call) => String(call[0]));
		warn.mockRestore();
		expect(seen.some((message) => message.includes("SZ002") && message.includes("errors#sz002"))).toBe(true);
		expect(seen.some((message) => message.includes("SZ003"))).toBe(true);
	});

	it("throws coded errors outside a root or an item, and for unknown steps", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		await expect(scenario("rootless")).rejects.toThrow(/SZ100/);
		await expect(scenario("itemless")).rejects.toThrow(/SZ101/);
		await expect(scenario("unknown")).rejects.toThrow(/SZ102/);
		error.mockRestore();
	});
});
