import { type ComponentProps, dynamic, isServer, type JSX, type ValidComponent } from "@solidjs/web";
import { fail, type Step, warn } from "@stepperize/core";
import {
	checkRoot,
	checkTrigger,
	contentAttrs,
	descriptionAttrs,
	focusInside,
	HIDDEN,
	type ItemValue,
	indicatorAttrs,
	itemAttrs,
	itemBits,
	itemValue,
	joinIds,
	listAttrs,
	navAttrs,
	navBits,
	navIdle,
	OPTION_KEYS,
	onListKeydown,
	reportError,
	rootAttrs,
	statusBits,
	statuses,
	stepChanged,
	triggerAttrs,
	type Ui,
} from "@stepperize/core/primitives";
import {
	type Accessor,
	type Component,
	createComponent,
	createContext,
	createEffect,
	createMemo,
	createSignal,
	createUniqueId,
	DEV,
	For,
	isStatic,
	omit,
	onCleanup,
	onSettled,
	children as resolveChildren,
	Show,
	untrack,
	useContext,
} from "solid-js";
import type { Scope } from "./definition";
import { layer } from "./layer";
import type { ContentOwnProps, ItemOwnProps, ListOwnProps, Polymorphic, RootProps } from "./types";

/** Unstyled, accessible components bound to one flow, so `step` props are typed with its ids. */
export type Primitives<S extends readonly Step[]> = {
	Root: Component<RootProps<S>>;
	List: Polymorphic<"ol", ListOwnProps<S>>;
	Item: Polymorphic<"li", ItemOwnProps<S>>;
	Trigger: Polymorphic<"button">;
	Title: Polymorphic<"span">;
	Description: Polymorphic<"span">;
	Indicator: Polymorphic<"span">;
	Content: Polymorphic<"div", ContentOwnProps<S>>;
	Prev: Polymorphic<"button">;
	Next: Polymorphic<"button">;
	/** The enclosing `Stepper.Item`: its step, index, state and whether it can be reached. Reactive, like props. */
	useItem: () => ItemValue<S>;
};

type RootValue = {
	/** Live: its fields follow the Root. */
	ui: Ui;
	/** Tabs need triggers: each one tells its Root while it is mounted. Returns how to leave. */
	register: () => () => void;
};

// `null` is "not there": without a default, Solid throws its own error instead of our coded ones.
const UiContext = createContext<RootValue | null>(null);
const ItemContext = createContext<ItemValue | null>(null);
/** The step index a `Stepper.List` function is rendering, so its Item needs no `step` prop. */
const IndexContext = createContext(-1);
/** `tabs` is true inside a tablist: its items are presentational. */
const TablistContext = createContext<{ readonly tabs: boolean } | null>(null);
/** `true` inside a `Stepper.Trigger`: a Description there is its description, not part of its name. */
const TriggerContext = createContext(false);
/**
 * Whether the enclosing Item holds a Description: its trigger only points at one
 * that is on the page. Each Description counts itself while it is mounted.
 */
const DescribedContext = createContext<{ readonly described: boolean; add: () => void } | null>(null);

const useRoot = () => useContext(UiContext) ?? fail("SZ100", "Missing Stepper.Root. Render the primitives inside it.");

function useItem<S extends readonly Step[]>(): ItemValue<S> {
	return (useContext(ItemContext) ??
		fail("SZ101", "Missing Stepper.Item. Render this primitive inside a Stepper.Item.")) as ItemValue<S>;
}

/**
 * A primitive's props as its implementation sees them: `T` erased. What it does
 * not read goes to the element untouched.
 */
type Erased<Own = unknown> = Own &
	Omit<{ as?: ValidComponent; ref?: unknown; children?: JSX.Element }, keyof Own> & { [attribute: string]: unknown };

/**
 * Callers see a signature generic over what `as` renders, so its props and `ref`
 * are typed; the implementation is the same for every `T`. The one cast between them.
 */
const polymorphic = <Default extends ValidComponent, Own = unknown>(render: (props: Erased<Own>) => JSX.Element) =>
	render as Polymorphic<Default, Own>;

/** Run the caller's handler: a function, or Solid's `[function, data]` pair. */
function call(handler: unknown, event: Event) {
	if (typeof handler === "function") handler(event);
	else if (Array.isArray(handler) && typeof handler[0] === "function") handler[0](handler[1], event);
}

/** Hand an element to the caller's `ref`: a function, or a list of them. */
function assignRef(ref: unknown, node: Element) {
	if (typeof ref === "function") ref(node);
	else if (Array.isArray(ref)) for (const each of ref) assignRef(each, node);
}

/** A plain tag, for the elements no `as` replaces. */
const tag = <T extends "div" | "span">(name: T, props: object) =>
	createComponent(dynamic(() => name, { static: true }) as Component<object>, props as ComponentProps<T>);

/**
 * Render the default tag, or what `as` names. `attrs` wins over what the caller
 * passed, except where a primitive only sets a default. In development, check
 * that an `as` component really put the props on an element.
 */
function element(
	name: string,
	fallback: string,
	local: { as?: ValidComponent; ref?: unknown },
	rest: object,
	// Opaque to the types: an index signature would swallow `component`.
	attrs: () => object,
	extra: object,
	check?: (node: Element) => void,
) {
	let node: Element | undefined;
	const ref = (value: Element) => {
		node = value;
		assignRef(local.ref, value);
	};
	if (DEV) {
		onSettled(() => {
			if (node) check?.(node);
			else if (typeof local.as === "function") {
				warn(
					"SZ001",
					`Stepper.${name} received an \`as\` component that did not spread its props (including \`ref\`) onto an element, so ARIA attributes and handlers are missing.`,
				);
			}
		});
	}
	// A literal `as`, or none, cannot change: Solid then renders it without a computation.
	const target = dynamic(() => local.as ?? fallback, { static: isStatic(local, "as") }) as Component<object>;
	return createComponent(target, layer(rest, attrs, extra, { ref }));
}

const NONE = () => ({});

/** `<Show>` as Content uses it: one signature instead of the keyed overloads. */
const Mount = Show as Component<{ when: boolean; children: JSX.Element }>;

/** `<For>` as List uses it. */
const Steps = For as Component<{
	each: readonly Step[];
	children: (step: Step, position: Accessor<number>) => JSX.Element;
}>;

/**
 * For Prev and Next: `type="button"` unless `as` names another tag. A component
 * gets it too: a design-system button inside a form would otherwise submit it.
 * It is a default, so a `type` the caller passes still wins.
 */
const buttonType = (as: unknown) => (typeof as === "string" && as !== "button" ? {} : { type: "button" });

/**
 * A render function declares its parameter, the rule `<Show>` and `<Match>`
 * follow. A function without one is content: one of Solid's own accessors, such
 * as what `<For>` or `<Show>` returns.
 */
const renders = <F extends (...args: never[]) => JSX.Element>(children: JSX.Element | F): children is F =>
	typeof children === "function" && children.length > 0;

/**
 * Children that may be a function of something the primitive knows. The call is
 * not tracked, as in `<Show>`: what the function reads at its top level must not
 * render the whole subtree again, only the expressions in its JSX follow the flow.
 */
const resolve = <T>(children: JSX.Element | ((value: T) => JSX.Element), value: T): JSX.Element =>
	renders(children) ? untrack(() => children(value)) : children;

function createRoot<S extends readonly Step[]>(scope: Scope<S>): Component<RootProps<S>> {
	return (props) => {
		const rest = omit(props, ...OPTION_KEYS, "orientation", "messages", "children", "ref") as Erased;
		// Only the option keys are read from the props, never the children or attributes.
		const shared = scope.useFlow(props);
		// The same on the server and the client. The dash keeps one Root's prefix from starting another's.
		const id = `${createUniqueId()}-`;
		// Tabs need triggers. Assume them (server HTML and the usual layout never change),
		// then count the ones that actually mounted.
		const [triggers, setTriggers] = createSignal(0, { ownedWrite: true });
		const [mounted, setMounted] = createSignal(false);
		onSettled(() => {
			setMounted(true);
		});
		const orientation = () => props.orientation ?? "horizontal";
		const ui: Ui = {
			id,
			get orientation() {
				return orientation();
			},
			// The policy the flow applies, so the markup never disagrees with what a click does.
			get tabs() {
				return !shared.stepper.isLinear && ui.triggers;
			},
			get triggers() {
				return !mounted() || triggers() > 0;
			},
			// The Root's name, which a tablist repeats.
			get label() {
				return rest["aria-label"] as string | undefined;
			},
			get labelledby() {
				return rest["aria-labelledby"] as string | undefined;
			},
		};
		const value: RootValue = {
			ui,
			register: () => {
				setTriggers((count) => count + 1);
				return () => {
					setTriggers((count) => count - 1);
				};
			},
		};
		const status = createMemo(() => statusBits(shared.view()));
		const index = createMemo(() => shared.view().index);
		let root: HTMLDivElement | undefined;
		let region: HTMLSpanElement | undefined;
		createEffect(
			() => {
				index();
				// This half runs before Solid touches the DOM: was focus in this stepper?
				return focusInside(root);
			},
			(inside) => {
				stepChanged(root, region, shared.flow.current, ui, inside);
			},
			{ defer: true },
		);
		const attrs: () => object = () => rootAttrs(orientation(), status());
		// What each trigger's `aria-describedby` points at: three hidden spans, their text in the page's language.
		const texts = createMemo(() => statuses(ui, props.messages));
		if (DEV) {
			onSettled(() => {
				if (root) checkRoot(root);
			});
		}

		return createComponent(scope.FlowContext, {
			value: shared,
			get children() {
				return createComponent(UiContext, {
					value,
					get children() {
						return tag(
							"div",
							layer(attrs, rest, {
								ref: (node: HTMLDivElement) => {
									root = node;
									assignRef(props.ref, node);
								},
								get children() {
									return [
										// The function only tracks what it reads, so a Root that ignores the stepper never updates for it.
										resolve(props.children, shared.stepper),
										tag("span", {
											ref: (node: HTMLSpanElement) => {
												region = node;
											},
											"aria-live": "polite",
											style: HIDDEN,
										}),
										// Fixed ids: only each span's text follows `messages`, never the Root's content.
										...statuses(ui).map(({ id }, index) =>
											tag("span", {
												id,
												hidden: true,
												get children() {
													return texts()[index].text;
												},
											}),
										),
									];
								},
							}),
						);
					},
				});
			},
		});
	};
}

function createList<S extends readonly Step[]>(scope: Scope<S>) {
	return polymorphic<"ol", ListOwnProps<S>>((props) => {
		const rest = omit(props, "orientation", "children", "as", "ref", "onKeyDown") as Erased;
		const { ui } = useRoot();
		// Read lazily in the handler. The path only changes when its steps do, so navigation updates nothing here.
		const { flow, stepper } = scope.useShared();
		const orientation = () => props.orientation ?? ui.orientation;
		return createComponent(TablistContext, {
			value: ui,
			get children() {
				// What the caller passes wins over the computed attributes, as in every other binding.
				return element(
					"List",
					"ol",
					props,
					layer(() => {
						const attrs = listAttrs(ui, orientation());
						// A name you give the List wins: then neither of the Root's is added, since an
						// `aria-labelledby` from the Root would override your `aria-label`.
						if (rest["aria-label"] !== undefined || rest["aria-labelledby"] !== undefined) {
							attrs["aria-label"] = attrs["aria-labelledby"] = undefined;
						}
						return attrs;
					}, rest),
					NONE,
					{
						// Solid types `currentTarget` as the element the handler is on.
						onKeyDown: (event: KeyboardEvent & { currentTarget: HTMLElement }) => {
							call(props.onKeyDown, event);
							onListKeydown(event, event.currentTarget, flow, ui, orientation());
						},
						get children() {
							const children = props.children;
							// Called once for each step that joins the path, untracked like every other render function.
							return renders(children)
								? createComponent(Steps, {
										get each() {
											return stepper.path;
										},
										children: (step, position) =>
											createComponent(IndexContext, {
												value: scope.positions.get(step.id) ?? -1,
												get children() {
													return untrack(() => children(step, position()));
												},
											}),
									})
								: children;
						},
					},
				);
			},
		});
	});
}

function createItem<S extends readonly Step[]>(scope: Scope<S>) {
	return polymorphic<"li", ItemOwnProps<S>>((props) => {
		const rest = omit(props, "step", "children", "as", "ref") as Erased;
		const tablist = useContext(TablistContext);
		// A Provider without a Root has Items too: they render as before.
		const ui = useContext(UiContext)?.ui;
		const auto = useContext(IndexContext);
		const { view } = scope.useShared();
		const index = () => (props.step === undefined ? auto : (scope.positions.get(props.step) ?? -1));
		const step = (): S[number] =>
			scope.steps[index()] ??
			fail(
				props.step === undefined ? "SZ101" : "SZ102",
				props.step === undefined
					? "Stepper.Item needs a `step` prop outside a Stepper.List function."
					: `Step "${props.step}" not found.`,
			);
		// One number per item, its trigger included: it only changes when what they show does.
		const bits = createMemo(() => itemBits(view(), step().id));
		const value = createMemo(() => itemValue<S>(step(), index(), bits()));
		const item: ItemValue<S> = {
			get step() {
				return value().step;
			},
			get index() {
				return value().index;
			},
			get position() {
				return value().position;
			},
			get total() {
				return value().total;
			},
			get state() {
				return value().state;
			},
			get invalid() {
				return value().invalid;
			},
			get disabled() {
				return value().disabled;
			},
			get pending() {
				return value().pending;
			},
		};
		// Without triggers the Items are a display of the progress: they say which step is current,
		// and each one points at its status, as a trigger would.
		const attrs = createMemo(() => itemAttrs(value(), !!tablist?.tabs, ui));
		// Counted while the Descriptions set up, before anything is rendered, so the server knows too.
		// The number is the truth, and the signal says that it changed: a signal shows a write only later.
		let descriptions = 0;
		const [changed, setChanged] = createSignal(0, { ownedWrite: true });
		const count = (by: number) => {
			descriptions += by;
			// Nothing renders twice on the server, where Solid refuses writes.
			if (!isServer) setChanged(descriptions);
		};
		const described = {
			get described() {
				changed();
				return descriptions > 0;
			},
			add: () => {
				count(1);
				onCleanup(() => count(-1));
			},
		};
		return createComponent(ItemContext, {
			value: item,
			get children() {
				return createComponent(DescribedContext, {
					value: described,
					get children() {
						return element(
							"Item",
							"li",
							props,
							layer(attrs, rest),
							// Yours first, then the step's status.
							() => ({
								"aria-describedby": joinIds(rest["aria-describedby"] as string, attrs()["aria-describedby"] as string),
							}),
							{
								get children() {
									return resolve(props.children, item);
								},
							},
						);
					},
				});
			},
		});
	});
}

function createTrigger<S extends readonly Step[]>(scope: Scope<S>) {
	return polymorphic<"button">((props) => {
		const rest = omit(props, "children", "as", "ref", "disabled", "onClick") as Erased;
		const { ui, register } = useRoot();
		// Read lazily in the handler: the item above already follows this step.
		const { flow } = scope.useShared();
		const item = useItem<S>();
		const parts = useContext(DescribedContext);
		const [mounted, setMounted] = createSignal(false);
		onSettled(() => {
			setMounted(true);
			return register();
		});
		// A Description after the trigger counts itself too late for the server. Until mounted, keep what the
		// trigger first saw, the same on both sides: a change hydration skips would never reach the DOM.
		let first: boolean | undefined;
		const described = () => {
			// Solid creates children when something reads them: a Description in here counts itself first.
			children();
			const now = !!parts?.described;
			first ??= now;
			return mounted() ? now : first;
		};
		// Only steps blocked before the running move are natively `disabled`: see `triggerAttrs`.
		let blocked = untrack(() => item.disabled);
		const disabled = createMemo(() => {
			if (!item.pending) blocked = item.disabled;
			return !!props.disabled || blocked;
		});
		// A Description in here describes the trigger rather than adding to its name.
		const children = resolveChildren(() =>
			createComponent(TriggerContext, {
				value: true,
				get children() {
					return props.children;
				},
			}),
		);
		return element(
			"Trigger",
			"button",
			props,
			// A default only: with `as`, the type of your own element stands. A trigger is often a link.
			layer(() => (props.as ? {} : { type: "button" }), rest),
			() => {
				const attrs = triggerAttrs(ui, item, disabled(), item.total, described());
				// Yours first, then the step's Description and its status ("Completed", "Not completed", "Has errors").
				return {
					...attrs,
					"aria-describedby": joinIds(rest["aria-describedby"] as string, attrs["aria-describedby"] as string),
				};
			},
			{
				onClick: (event: MouseEvent) => {
					call(props.onClick, event);
					if (!event.defaultPrevented && !item.pending) flow.goTo(item.step.id).catch(reportError);
				},
				get children() {
					return children();
				},
			},
			(node) => checkTrigger(node, item.step.id),
		);
	});
}

/** `Title` and `Description`: a `span` showing the same-named field of the step, unless you pass children. */
function createText(field: "title" | "description") {
	return polymorphic<"span">((props) => {
		const rest = omit(props, "children", "as", "ref") as Erased;
		const item = useContext(ItemContext);
		const ui = useContext(UiContext)?.ui;
		const inTrigger = useContext(TriggerContext);
		if (field === "description" && item && ui) useContext(DescribedContext)?.add();
		// A Description in an Item is what its trigger's `aria-describedby` points at. Inside the trigger it is
		// hidden as well, so it is read once, as the description, and not again as part of the name.
		const described = () =>
			field === "description" && item && ui ? descriptionAttrs(ui, item.step.id, inTrigger) : {};
		return element(
			field === "title" ? "Title" : "Description",
			"span",
			props,
			layer({ "data-component": `stepper-${field}` }, described, rest),
			NONE,
			{
				get children() {
					// The fields are yours: whatever they hold is rendered, like any child.
					const step: { id: string; title?: JSX.Element; description?: JSX.Element } | undefined = item?.step;
					return props.children ?? step?.[field];
				},
			},
		);
	});
}

/** A decorative mark for the step: hidden from assistive technology, styled through `data-state`. */
const Indicator = polymorphic<"span">((props) => {
	const rest = omit(props, "children", "as", "ref") as Erased;
	const item = useItem();
	return element(
		"Indicator",
		"span",
		props,
		layer(() => indicatorAttrs(item), rest),
		NONE,
		{
			get children() {
				return props.children;
			},
		},
	);
});

function createContent<S extends readonly Step[]>(scope: Scope<S>) {
	return polymorphic<"div", ContentOwnProps<S>>((props) => {
		const rest = omit(props, "step", "forceMount", "children", "as", "ref") as Erased;
		const { ui } = useRoot();
		const { view } = scope.useShared();
		// Evaluated now, not when shown: no step is ever current under an unknown id, so a typo would
		// otherwise render nothing, silently.
		const step = createMemo(
			() => scope.steps[scope.positions.get(props.step) ?? -1] ?? fail("SZ102", `Step "${props.step}" not found.`),
		);
		const active = createMemo(() => view().current.id === step().id);
		return createComponent(Mount, {
			get when() {
				return active() || !!props.forceMount;
			},
			get children() {
				return element(
					"Content",
					"div",
					props,
					layer(() => contentAttrs(ui, step(), active()), rest),
					NONE,
					{
						get children() {
							return props.children;
						},
					},
				);
			},
		});
	});
}

/**
 * `Next` validates the current step and moves on; on the last step it finishes the
 * flow (`onFinish`) once. `Prev` goes back to the step you came from.
 */
function createNav<S extends readonly Step[]>(dir: "next" | "prev", scope: Scope<S>) {
	return polymorphic<"button">((props) => {
		const rest = omit(props, "children", "as", "ref", "disabled", "onClick") as Erased;
		const { flow, view } = scope.useShared();
		const bits = createMemo(() => navBits(view(), dir));
		return element(
			dir === "next" ? "Next" : "Prev",
			"button",
			props,
			layer(() => buttonType(props.as), rest),
			() => navAttrs(dir, bits(), !!props.disabled),
			{
				onClick: (event: MouseEvent) => {
					call(props.onClick, event);
					// Nothing awaits a click: a move that throws (a guard, a schema, a rejecting `onFinish`) is
					// reported like an error in any event listener. The flow is idle again, so the button works.
					if (!event.defaultPrevented && !navIdle(bits())) flow[dir]().catch(reportError);
				},
				get children() {
					return props.children;
				},
			},
		);
	});
}

const Title = createText("title");
const Description = createText("description");

export function createPrimitives<S extends readonly Step[]>(scope: Scope<S>): Primitives<S> {
	return {
		Root: createRoot(scope),
		List: createList(scope),
		Item: createItem(scope),
		Trigger: createTrigger(scope),
		Title,
		Description,
		Indicator,
		Content: createContent(scope),
		Prev: createNav("prev", scope),
		Next: createNav("next", scope),
		useItem,
	};
}
