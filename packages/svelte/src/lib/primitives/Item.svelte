<script lang="ts">
import { fail, type Step } from "@stepperize/core";
import { type ItemValue, itemAttrs, itemBits, itemValue, joinIds } from "@stepperize/core/primitives";
import { useShared } from "../flow.svelte.js";
import { useScope } from "../scope.js";
import type { ChildProps, ItemProps } from "../types.js";
import { findRoot, inTablist, setDescribed, setItem, useElement, useIndex } from "./context.svelte.js";

let { step: id, ref = $bindable(null), children, child, ...rest }: ItemProps<readonly Step[]> = $props();

const scope = useScope();
// Not required: under a Provider alone an Item still renders, as it always has.
const ui = findRoot()?.ui;
const { view } = useShared(scope);
const auto = useIndex();
const attach = useElement<HTMLLIElement>(
	"Item",
	(node) => (ref = node),
	() => !!child,
);
const index = $derived(id === undefined ? auto : (scope.positions.get(id) ?? -1));
const step = $derived(
	scope.steps[index] ??
		fail(
			id === undefined ? "SZ101" : "SZ102",
			id === undefined
				? "Stepper.Item needs a `step` prop outside the `item` snippet of a Stepper.List."
				: `Step "${id}" not found.`,
		),
);
// One number per item, its trigger included: it only changes when what they show does.
const bits = $derived(itemBits(view(), step.id));
const value = $derived(itemValue(step, index, bits));
const item: ItemValue = {
	get step() {
		return value.step;
	},
	get index() {
		return value.index;
	},
	get position() {
		return value.position;
	},
	get total() {
		return value.total;
	},
	get state() {
		return value.state;
	},
	get invalid() {
		return value.invalid;
	},
	get disabled() {
		return value.disabled;
	},
	get pending() {
		return value.pending;
	},
};
setItem(item);

// How many Descriptions this Item holds. Assumed until it mounts (server HTML and the usual
// markup never change), then counted: a trigger points only at a Description on the page.
let descriptions = $state(0);
let mounted = $state(false);
$effect(() => {
	mounted = true;
});
setDescribed({
	get described() {
		return !mounted || descriptions > 0;
	},
	register: () => {
		descriptions++;
		return () => {
			descriptions--;
		};
	},
});
const attrs = $derived.by(() => {
	// Without triggers the Items are a display of the progress: they say which step is
	// current, and each one points at its status, as a trigger would.
	const own = itemAttrs(value, inTablist(), ui);
	return {
		...own,
		...rest,
		// Yours first, then the step's status.
		"aria-describedby": joinIds(rest["aria-describedby"], own["aria-describedby"] as string | undefined),
		...attach,
	};
});
</script>

{#if child}
	{@render child({ props: attrs as ChildProps })}
{:else}
	<li {...attrs}>{@render children?.(item)}</li>
{/if}
