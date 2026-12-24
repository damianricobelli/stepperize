import { $PROXY, createMemo } from "solid-js";

/**
 * One reactive props object out of several: a later source wins, unless its value is `undefined`.
 *
 * Solid's `merge` lets an explicit `undefined` win. For a primitive that would mean that
 * `type={maybe}` drops `type="button"` (and the button submits its form), and that an ARIA
 * attribute a primitive has no value for erases the one the caller wrote.
 *
 * A source that is a function is computed once per change, not once per key.
 */
export function layer(...sources: (object | (() => object))[]): object {
	const layers = sources.map((source) =>
		typeof source === "function" ? createMemo(source as () => object) : () => source,
	) as (() => Record<PropertyKey, unknown>)[];
	const get = (key: PropertyKey) => {
		// Solid keeps what an `omit` or `merge` view stands for under symbols: a source's is not ours.
		if (typeof key === "symbol") return undefined;
		for (let i = layers.length - 1; i >= 0; i--) {
			const value = layers[i]()[key];
			if (value !== undefined) return value;
		}
	};
	// From the last one too, and no further than needed: whoever asks for `children` must not end up
	// following the attributes, or each change of these would render the children again.
	const has = (key: PropertyKey) =>
		typeof key !== "symbol" && layers.some((_, i) => key in layers[layers.length - 1 - i]());
	const proxy: object = new Proxy(
		{},
		{
			// `$PROXY` is how a spread, `merge` and `omit` know that keys can come and go.
			get: (_, key) => (key === $PROXY ? proxy : get(key)),
			has: (_, key) => key === $PROXY || has(key),
			ownKeys: () => [...new Set(layers.flatMap((read) => Object.keys(read())))],
			getOwnPropertyDescriptor: (_, key) =>
				has(key) ? { configurable: true, enumerable: true, get: () => get(key) } : undefined,
		},
	);
	return proxy;
}
