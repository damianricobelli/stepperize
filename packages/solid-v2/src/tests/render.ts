import { type JSX, render as mount } from "@solidjs/web";
import { createComponent, Errored, untrack } from "solid-js";

const mounted: (() => void)[] = [];

/** Render into a fresh container. `cleanup` disposes everything rendered so far. */
export function render(ui: () => JSX.Element) {
	const container = document.createElement("div");
	document.body.appendChild(container);
	const dispose = mount(ui, container);
	const unmount = () => {
		dispose();
		container.remove();
	};
	mounted.push(unmount);
	return { container, unmount };
}

export function cleanup() {
	for (const unmount of mounted.splice(0)) unmount();
}

/** What a component throws while it renders, as the nearest error boundary receives it. */
export function failure(ui: () => JSX.Element): unknown {
	let caught: unknown;
	render(() =>
		createComponent(Errored, {
			fallback: (error) => {
				caught = untrack(error);
				return null;
			},
			get children() {
				return ui();
			},
		}),
	);
	return caught;
}

/** Let promises and Solid's effects settle. */
export const settle = () => new Promise<void>((resolve) => setTimeout(resolve));
