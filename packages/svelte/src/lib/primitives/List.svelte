<script lang="ts">
import type { Step } from "@stepperize/core";
import { listAttrs, onListKeydown } from "@stepperize/core/primitives";
import type { KeyboardEventHandler } from "svelte/elements";
import { useShared } from "../flow.svelte.js";
import { useScope } from "../scope.js";
import type { ListChildProps, ListProps } from "../types.js";
import { setTablist, useElement, useRoot } from "./context.svelte.js";
import Index from "./Index.svelte";

let {
	orientation,
	ref = $bindable(null),
	item,
	children,
	child,
	onkeydown,
	...rest
}: ListProps<readonly Step[]> = $props();

const scope = useScope();
const { ui } = useRoot();
// Read lazily in the handler so the List never updates on navigation.
const { flow } = useShared(scope);
setTablist(ui);
const attach = useElement<HTMLOListElement>(
	"List",
	(node) => (ref = node),
	() => !!child,
);
const direction = $derived(orientation ?? ui.orientation);
// Typed for any element: a `child` snippet may put it on a `nav` or a `div`.
const keydown: KeyboardEventHandler<HTMLElement> = (event) => {
	// Your handler was typed for the default `ol`; with `child` it gets your element.
	onkeydown?.(event as Parameters<KeyboardEventHandler<HTMLOListElement>>[0]);
	// Arrow keys, Home and End move focus only (manual activation); Enter and Space press the tab.
	onListKeydown(event, event.currentTarget, flow, ui, direction);
};
const attrs = $derived.by(() => {
	const own = listAttrs(ui, direction);
	// A tablist repeats the Root's name. A name you give the List wins, whichever attribute holds it.
	if (rest["aria-label"] != null || rest["aria-labelledby"] != null) {
		own["aria-label"] = own["aria-labelledby"] = undefined;
	}
	return { ...own, ...rest, ...attach, onkeydown: keydown };
});
</script>

{#if child}
	{@render child({ props: attrs as ListChildProps })}
{:else}
	<ol {...attrs}>
		{#if item}
			{#each scope.steps as step, index (step.id)}
				<Index {index}>{@render item(step, index)}</Index>
			{/each}
		{:else}
			{@render children?.()}
		{/if}
	</ol>
{/if}
