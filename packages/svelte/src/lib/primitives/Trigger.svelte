<script lang="ts">
import type { Step } from "@stepperize/core";
import { checkTrigger, joinIds, reportError, triggerAttrs } from "@stepperize/core/primitives";
import { untrack } from "svelte";
import type { MouseEventHandler } from "svelte/elements";
import { useShared } from "../flow.svelte.js";
import { useScope } from "../scope.js";
import type { ButtonChildProps, ButtonProps } from "../types.js";
import { findDescribed, setTrigger, useElement, useItem, useRoot } from "./context.svelte.js";

let { ref = $bindable(null), children, child, disabled, onclick, ...rest }: ButtonProps = $props();

const scope = useScope();
const { ui, register } = useRoot();
// Read lazily in the handler: the item above already follows this step.
const { flow } = useShared(scope);
const item = useItem<readonly Step[]>();
// Whether the Item holds a Description to point at.
const described = findDescribed();
const attach = useElement<HTMLButtonElement>(
	"Trigger",
	(node) => (ref = node),
	() => !!child,
	(node) => checkTrigger(node, item.step.id),
);
$effect(() => untrack(register));
// A Description in here describes the trigger rather than adding to its name.
setTrigger();

// Only steps blocked before the running move are natively `disabled`: see `triggerAttrs`.
// While a move runs every step reports `disabled`; keeping the value from before it keeps
// the clicked trigger focusable. Updated before the DOM is, in the same flush.
let blocked = $state.raw(untrack(() => item.disabled));
$effect.pre(() => {
	if (!item.pending) blocked = item.disabled;
});
const click: MouseEventHandler<HTMLElement> = (event) => {
	// Your handler was typed for the default `button`; with `child` it gets your element.
	onclick?.(event as Parameters<MouseEventHandler<HTMLButtonElement>>[0]);
	if (!event.defaultPrevented && !item.pending) flow.goTo(item.step.id).catch(reportError);
};
const attrs = $derived.by(() => {
	const own = triggerAttrs(ui, item, !!disabled || blocked, scope.steps.length, described?.described ?? true);
	return {
		// A default only: with `child`, the type of your own element stands.
		...(child ? {} : { type: "button" as const }),
		...rest,
		...own,
		// Yours first, then the step's Description and its status ("Completed", "Not completed", "Has errors").
		"aria-describedby": joinIds(rest["aria-describedby"], own["aria-describedby"] as string | undefined),
		...attach,
		onclick: click,
	};
});
</script>

{#if child}
	{@render child({ props: attrs as ButtonChildProps })}
{:else}
	<button {...attrs}>{@render children?.()}</button>
{/if}
