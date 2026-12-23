import type { Id, Options, Step, Stepper } from "@stepperize/core";
import type { ItemValue, Messages } from "@stepperize/core/primitives";
import type React from "react";

/** `ItemValue` is what `Stepper.useItem()` returns for the enclosing `Stepper.Item`. */
export type { ItemValue, Messages };

/** Props a render function receives: spread them all, including `ref` and `children`. */
export type RenderProp<E extends React.ElementType> = (props: React.ComponentPropsWithRef<E>) => React.ReactNode;

export type PrimitiveProps<E extends React.ElementType> = Omit<React.ComponentPropsWithoutRef<E>, "children"> & {
	/** Render your own element. Spread the props you receive: they carry ARIA, ids, handlers and `ref`. */
	render?: RenderProp<E>;
	children?: React.ReactNode;
	ref?: React.Ref<React.ComponentRef<E>>;
};

export type Orientation = "horizontal" | "vertical";

/** `Stepper.Root` creates the flow: it accepts every flow option plus `div` props. */
export type RootProps<S extends readonly Step[]> = Omit<
	React.ComponentPropsWithoutRef<"div">,
	"children" | "onChange"
> &
	Options<S> & {
		orientation?: Orientation;
		/**
		 * What a step's status is called for screen readers: each trigger is described as
		 * "Completed", "Not completed" or "Has errors". Pass them in your page's language.
		 */
		messages?: Partial<Messages>;
		ref?: React.Ref<HTMLDivElement>;
		/** Content, or a function receiving the current stepper. */
		children?: React.ReactNode | ((stepper: Stepper<S>) => React.ReactNode);
	};

export type ListProps<S extends readonly Step[]> = Omit<PrimitiveProps<"ol">, "children"> & {
	orientation?: Orientation;
	/** Content, or a function called for each step of the flow's `path`, in order. Items inside it know their step. */
	children?: React.ReactNode | ((step: S[number], index: number) => React.ReactNode);
};

/** `step` is optional inside a `Stepper.List` function; otherwise pass a step id. */
export type ItemProps<S extends readonly Step[]> = PrimitiveProps<"li"> & { step?: Id<S> };

export type ContentProps<S extends readonly Step[]> = PrimitiveProps<"div"> & {
	step: Id<S>;
	/** Keep the panel mounted (and `hidden`) while its step is not current, so form state survives. */
	forceMount?: boolean;
};

export type Component<Props> = (props: Props) => React.ReactNode;
