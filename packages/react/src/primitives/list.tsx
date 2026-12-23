import type { Id, Step, Stepper } from "@stepperize/core";
import { fail } from "@stepperize/core";
import { itemBits, itemValue, onListKeydown } from "@stepperize/core/primitives";
import React from "react";
import type { Scope } from "../definition";
import { useCommitEffect } from "../definition";
import {
	DescribedContext,
	element,
	IndexContext,
	ItemContext,
	joinIds,
	primitive,
	statusIds,
	useDevRef,
	useUi,
} from "./shared";
import type { Component, ItemProps, ItemValue, ListProps } from "./types";

/** `true` inside a tablist: its items are presentational. */
const TablistContext = React.createContext(false);

export function createList<S extends readonly Step[]>(scope: Scope<S>): Component<ListProps<S>> {
	const path = (s: Stepper<S>) => s.path;
	const nothing = () => undefined;
	return primitive<ListProps<S>, HTMLOListElement>("List", (props, forwardedRef) => {
		const ui = useUi();
		const { orientation = ui.orientation, render, children, onKeyDown, ...rest } = props;
		const flow = scope.useShared();
		// The same array until the path changes, so List does not re-render on navigation.
		const steps = scope.useSelect<readonly S[number][] | undefined>(
			flow,
			typeof children === "function" ? path : nothing,
		);
		const ref = useDevRef("List", render, forwardedRef);

		// Arrow keys, Home and End move focus only (manual activation); Enter and Space press the tab.
		const handleKeyDown = (e: React.KeyboardEvent<HTMLOListElement>) => {
			onKeyDown?.(e);
			onListKeydown(e.nativeEvent, e.currentTarget, flow, ui, orientation);
		};

		const domProps = {
			"data-component": "stepper-list",
			"data-orientation": orientation,
			role: ui.tabs ? ("tablist" as const) : undefined,
			"aria-orientation": ui.tabs ? orientation : undefined,
			// A tablist repeats the Root's name. A name you pass wins: then neither of the Root's is added,
			// since an `aria-labelledby` from the Root would override your `aria-label`.
			...(rest["aria-label"] === undefined && rest["aria-labelledby"] === undefined
				? {
						"aria-label": ui.tabs && !ui.labelledby ? (ui.label ?? "Stepper") : undefined,
						"aria-labelledby": ui.tabs ? ui.labelledby : undefined,
					}
				: {}),
			...rest,
			ref,
			onKeyDown: handleKeyDown,
			children:
				typeof children === "function"
					? steps?.map((step, index) => (
							<IndexContext.Provider key={step.id} value={scope.positions.get(step.id) ?? -1}>
								{children(step, index)}
							</IndexContext.Provider>
						))
					: children,
		};
		return <TablistContext.Provider value={ui.tabs}>{element("ol", domProps, render)}</TablistContext.Provider>;
	});
}

export function createItem<S extends readonly Step[]>(scope: Scope<S>): Component<ItemProps<S>> {
	return primitive<ItemProps<S>, HTMLLIElement>("Item", (props, forwardedRef) => {
		const { step: id, render, children, ...rest } = props;
		const inTablist = React.useContext(TablistContext);
		const ui = useUi();
		const auto = React.useContext(IndexContext);
		const flow = scope.useShared();
		const ref = useDevRef("Item", render, forwardedRef);
		const index = id === undefined ? auto : (scope.positions.get(id) ?? -1);
		const step = scope.steps[index] as S[number] | undefined;
		if (!step) {
			fail(
				id === undefined ? "SZ101" : "SZ102",
				id === undefined
					? "Stepper.Item needs a `step` prop outside a Stepper.List function."
					: `Step "${id}" not found.`,
			);
		}

		// One subscription per item, its trigger included, packed into a number so `Object.is`
		// is the equality check.
		const bits = scope.useSelect(flow, (s) => itemBits(s, step.id as Id<S>));
		const value = React.useMemo<ItemValue>(() => itemValue(step, index, bits), [step, index, bits]);

		// How many Descriptions this Item holds. Assumed until the first commit says otherwise, so server
		// HTML and hydration agree for the usual markup; a Description's own effect runs before this one.
		const descriptions = React.useRef(0);
		const [described, setDescribed] = React.useState(true);
		useCommitEffect(() => setDescribed(descriptions.current > 0), []);
		// Stable, so a Description registers once and not again on every change of `described`.
		const describe = React.useCallback(() => {
			descriptions.current++;
			setDescribed(true);
			return () => {
				descriptions.current--;
				if (!descriptions.current) setDescribed(false);
			};
		}, []);
		const describedValue = React.useMemo(() => ({ described, describe }), [described, describe]);

		const domProps = {
			"data-component": "stepper-item",
			"data-step": step.id,
			"data-state": value.state,
			"data-invalid": value.invalid ? "" : undefined,
			"data-disabled": value.disabled ? "" : undefined,
			// A step the path skips is not one of the steps shown.
			hidden: value.position < 0 || undefined,
			// A tablist owns its tabs directly: the <li> must not expose a listitem in between.
			role: inTablist ? ("presentation" as const) : undefined,
			...rest,
			// Without triggers the Items are a display of the progress: they say which step is
			// current, and each one points at its status, as a trigger would.
			...(ui.triggers
				? {}
				: {
						"aria-current": value.state === "current" ? ("step" as const) : undefined,
						"aria-describedby": joinIds(rest["aria-describedby"], statusIds(ui, value)),
					}),
			ref,
			children,
		};
		return (
			<ItemContext.Provider value={value}>
				<DescribedContext.Provider value={describedValue}>{element("li", domProps, render)}</DescribedContext.Provider>
			</ItemContext.Provider>
		);
	});
}
