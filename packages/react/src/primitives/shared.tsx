import { fail, type Step, warn } from "@stepperize/core";
import type { Ui } from "@stepperize/core/primitives";
import React from "react";
import { jsx } from "react/jsx-runtime";
import type { Component, ItemValue, RenderProp } from "./types";

type AnyRef = React.Ref<any> | undefined;

/** Set by `Stepper.Root`, read by every primitive below it. */
export type { Ui };

export const UiContext = React.createContext<Ui | null>(null);
export const ItemContext = React.createContext<ItemValue | null>(null);
/** The step index a `Stepper.List` function is rendering, so its Item needs no `step` prop. */
export const IndexContext = React.createContext(-1);
/** `true` inside a `Stepper.Trigger`: a Description there is its description, not part of its name. */
export const TriggerContext = React.createContext(false);
/**
 * Whether the Item has a Description, so its trigger only points at one that exists, and the
 * function a Description calls to say it is there (it returns the function that takes it back).
 */
export const DescribedContext = React.createContext<{ described: boolean; describe: () => () => void } | null>(null);

export const useUi = () =>
	React.useContext(UiContext) ?? fail("SZ100", "Missing Stepper.Root. Render the primitives inside it.");

export function useItem<S extends readonly Step[]>(): ItemValue<S> {
	const item = React.useContext(ItemContext);
	return (item ?? fail("SZ101", "Missing Stepper.Item. Render this primitive inside a Stepper.Item.")) as ItemValue<S>;
}

export { descriptionId, joinIds, panelId, statusIds, triggerId } from "@stepperize/core/primitives";

/** React 19 renders `inert` as a boolean; React 18 only knows it as an unknown attribute, set from a string. */
export const INERT: true | "" = Number.parseInt(React.version, 10) >= 19 ? true : "";

/** One callback ref that feeds both refs. Returns the only ref as-is when there is one. */
export function composeRefs(a: AnyRef, b: AnyRef): AnyRef {
	if (!a || !b) return a || b;
	return (value: unknown) => {
		for (const ref of [a, b]) {
			if (typeof ref === "function") ref(value);
			else (ref as { current: unknown }).current = value;
		}
	};
}

/** Render the default tag, or hand every prop (including `ref` and `children`) to the user's function. */
export function element<E extends keyof React.JSX.IntrinsicElements>(
	tag: E,
	props: Record<string, unknown>,
	render: RenderProp<E> | undefined,
): React.ReactNode {
	// `jsx` takes the props object as it is; `createElement` would copy it once more.
	return render ? render(props as never) : jsx(tag, props);
}

/** What every element primitive needs: a forwarded ref (React 18) and a DevTools name. */
export function primitive<Props, E extends Element = Element>(
	name: string,
	render: (props: Props, ref: React.ForwardedRef<E>) => React.ReactNode,
): Component<Props> {
	const component = React.forwardRef(render as never) as React.NamedExoticComponent;
	if (process.env.NODE_ENV !== "production") component.displayName = `Stepper.${name}`;
	return component as unknown as Component<Props>;
}

type DevRef = <T extends Element>(name: string, render: unknown, ref: AnyRef, check?: (element: T) => void) => AnyRef;

/**
 * In development, compose an internal ref to verify the element really mounted
 * (a render function that forgets to spread its props loses ARIA and handlers)
 * and run extra checks on it. In production this is the identity: no hooks, no cost.
 */
export const useDevRef: DevRef =
	process.env.NODE_ENV !== "production"
		? function useDevRef<T extends Element>(name: string, render: unknown, ref: AnyRef, check?: (element: T) => void) {
				const node = React.useRef<T | null>(null);
				const composed = React.useMemo(() => composeRefs(ref, node), [ref]);
				const latest = React.useRef({ check, render });
				latest.current = { check, render };
				React.useEffect(() => {
					if (node.current) latest.current.check?.(node.current);
					else if (latest.current.render) {
						warn(
							"SZ001",
							`Stepper.${name} received a render function that did not spread its props (including \`ref\`) onto an element, so ARIA attributes and handlers are missing.`,
						);
					}
				}, []);
				return composed;
			}
		: (_name, _render, ref) => ref;
