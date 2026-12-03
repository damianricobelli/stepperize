<script lang="ts">
import { descriptionAttrs } from "@stepperize/core/primitives";
import { untrack } from "svelte";
import { useExtra } from "../scope.js";
import type { ChildProps, TextProps } from "../types.js";
import { findDescribed, findItem, findRoot, inTrigger, useElement } from "./context.svelte.js";

let { ref = $bindable(null), children, child, ...rest }: TextProps = $props();

// `Title` and `Description`: a `span` showing the same-named field of the step, unless you pass children.
const field = useExtra<"title" | "description">();
const item = findItem();
// Only a Description in an Item is described: outside one, nothing points at it.
const ui = field === "description" && item ? findRoot()?.ui : undefined;
const hidden = inTrigger();
// Tells the Item it holds a Description, while this one is mounted.
const described = ui ? findDescribed() : undefined;
if (described) $effect(() => untrack(described.register));
const attach = useElement<HTMLSpanElement>(
	field === "title" ? "Title" : "Description",
	(node) => (ref = node),
	() => !!child,
);
const fallback = $derived((item?.step as Record<string, unknown> | undefined)?.[field]);
const attrs = $derived({
	"data-component": `stepper-${field}`,
	// A Description in an Item is what its trigger's `aria-describedby` points at. Inside the trigger it is
	// hidden as well, so it is read once, as the description, and not again as part of the name.
	...(ui && item && descriptionAttrs(ui, item.step.id, hidden)),
	...rest,
	...attach,
});
</script>

{#if child}
	{@render child({ props: attrs as ChildProps })}
{:else}
	<span {...attrs}>{#if children}{@render children()}{:else}{fallback}{/if}</span>
{/if}
