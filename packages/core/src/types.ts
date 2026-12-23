/**
 * Minimal vendored copy of the [Standard Schema](https://standardschema.dev) v1
 * interface, so Zod, Valibot, ArkType and any other compliant library type and
 * validate step data with no runtime dependency.
 */
export interface StandardSchemaV1<Input = unknown, Output = Input> {
	readonly "~standard": {
		readonly version: 1;
		readonly vendor: string;
		readonly validate: (value: unknown) => StandardSchemaV1.Result<Output> | Promise<StandardSchemaV1.Result<Output>>;
		readonly types?: { readonly input: Input; readonly output: Output } | undefined;
	};
}

export namespace StandardSchemaV1 {
	export type Result<Output> =
		| { readonly value: Output; readonly issues?: undefined }
		| { readonly issues: ReadonlyArray<Issue> };
	export interface Issue {
		readonly message: string;
		readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined;
	}
}

export type Issue = StandardSchemaV1.Issue;

/** A step. Only `id` is required; add a `schema` to type and validate its data. Every other field is yours. */
export type Step = { id: string; schema?: StandardSchemaV1<any, any> };

/** Union of the step ids of a flow. */
export type Id<S extends readonly Step[]> = S[number]["id"];

/** The step with the given id. */
export type StepOf<S extends readonly Step[], I extends Id<S>> = Extract<S[number], { id: I }>;

type Types<S extends readonly Step[], I extends Id<S>> =
	StepOf<S, I> extends { schema: StandardSchemaV1<infer Input, infer Output> } ? [Input, Output] : [unknown, unknown];

/** What a step stores: its schema's input, or `unknown` without a schema. */
export type Input<S extends readonly Step[], I extends Id<S>> = Types<S, I>[0];

/** What a step's schema produces after validation, or `unknown` without a schema. */
export type Output<S extends readonly Step[], I extends Id<S>> = Types<S, I>[1];

type DuplicateId<S extends readonly Step[], Seen = never> = S extends readonly [
	infer First extends Step,
	...infer Rest extends readonly Step[],
]
	? string extends First["id"]
		? DuplicateId<Rest, Seen>
		: First["id"] extends Seen
			? First["id"]
			: DuplicateId<Rest, Seen | First["id"]>
	: never;

/**
 * Makes a repeated step id a type error. `defineStepper` and `createStepper`
 * apply it. A generic function of yours that wraps them does with the same
 * constraint: `<const S extends readonly Step[] & UniqueStepIds<S>>(steps: S)`.
 * On the type parameter, not on `steps`: TypeScript 5.0 would widen the ids.
 */
export type UniqueStepIds<S extends readonly Step[]> = [DuplicateId<S>] extends [never]
	? unknown
	: { error: `Duplicate step id "${DuplicateId<S>}"` };

/** The data of every step, keyed by step id. */
export type FlowData<S extends readonly Step[]> = { [I in Id<S>]?: Input<S, I> };

/** What the schema of every complete step produced, keyed by step id. */
export type FlowOutput<S extends readonly Step[]> = { [I in Id<S>]?: Output<S, I> };

/**
 * - `"current"`: the step being shown.
 * - `"complete"`: `next()` validated it and moved on, its data has not changed since, and the
 *   answers still lead through it: a step a changed answer skips is `"pending"` again, with its data kept.
 * - `"pending"`: everything else.
 */
export type StepState = "pending" | "current" | "complete";

/** Everything a flow needs to resume: plain JSON when your data is. */
export type Snapshot<S extends readonly Step[]> = {
	step: Id<S>;
	/** Steps walked to get here, oldest first. `prev()` returns along it. */
	history: Id<S>[];
	data: FlowData<S>;
	complete: Id<S>[];
};

/**
 * Why a move did not happen.
 * - `"invalid"`: the step's schema rejected its data. `issues` says why.
 * - `"guard"`: your `guard` returned `false`.
 * - `"policy"`: `linear` forbids jumping to that step, or `when` leaves it out.
 * - `"pending"`: another move is still running.
 * - `"boundary"`: there is no previous step.
 * - `"finished"`: the flow already finished. Any move, `setData`, `reset()` or `restore()` reopens it.
 * - `"cancelled"`: `reset()`, `restore()` or `destroy()` interrupted it.
 * - `"inactive"`: `step(id).next()` was called while another step was current. Nothing was saved.
 */
export type Reason = "invalid" | "guard" | "policy" | "pending" | "boundary" | "finished" | "cancelled" | "inactive";

export type Result<S extends readonly Step[]> =
	/** `to` is `null` when `next()` completed the last step: the flow is finished. */
	| { accepted: true; to: Id<S> | null; data: FlowData<S> }
	| { accepted: false; reason: Reason; issues?: ReadonlyArray<Issue> };

export type GuardContext<S extends readonly Step[]> = {
	from: S[number];
	/** `null` when `next()` is finishing the flow. */
	to: S[number] | null;
	direction: "next" | "prev" | "goTo";
	/** Flow data as it will be if the move is accepted. */
	data: FlowData<S>;
	/** Aborted when the move is cancelled. Pass it to `fetch`. */
	signal: AbortSignal;
};

export type Options<S extends readonly Step[]> = {
	/** Only move forward through `next()`, which validates. Completed steps can be revisited. Default `false`. */
	linear?: boolean;
	/**
	 * Where each step leads, from its validated data. Steps without an entry go
	 * to the following one. `null` ends the flow at that step, so a flow can have
	 * more than one ending; a branch may also return `null`. The second argument
	 * is the data of every step, for branches that depend on an earlier answer.
	 *
	 * When a changed answer sends the flow another way, the steps it no longer
	 * leads through stop being complete and leave `output`, but keep their data.
	 * Branches can run more than once: keep them free of side effects.
	 *
	 * @example
	 * next: {
	 *   account: (data) => (data.type === "team" ? "team" : "payment"),
	 *   profile: (_data, flow) => (flow.account?.type === "team" ? "invite" : "done"),
	 *   rejected: null,
	 * }
	 */
	next?: { [I in Id<S>]?: ((data: Output<S, I>, flow: FlowData<S>) => Id<S> | null) | null };
	/**
	 * Which steps are part of the flow, from the data of every step as it is now,
	 * drafts included. Steps without an entry always are. A step left out is
	 * skipped by `next()` and `prev()`, cannot be reached with `goTo()`, and is
	 * neither in `path` nor in `output`; its data is kept.
	 *
	 * Conditions run often: keep them fast and free of side effects.
	 *
	 * @example
	 * when: {
	 *   team: (data) => data.account?.type === "team",
	 *   login: () => !isLoggedIn,
	 * }
	 */
	when?: { [I in Id<S>]?: (data: FlowData<S>) => boolean | null | undefined };
	/** Runs after validation and before every move. Return `false` to cancel it. May be async. */
	// biome-ignore lint/suspicious/noConfusingVoidType: a guard that returns nothing allows the move.
	guard?: (context: GuardContext<S>) => boolean | void | Promise<boolean | void>;
	/**
	 * Called after the step, data or completion changes. Persist the snapshot to resume later.
	 * `setData` calls it too: debounce slow writes when you save drafts on every keystroke.
	 */
	onChange?: (snapshot: Snapshot<S>) => void;
	/**
	 * Called once when `next()` completes the last step. Submit here. `output` is
	 * what the schemas produced for every complete step (transforms and defaults
	 * applied), so never a step the answers skipped; `data` is everything as it
	 * was typed, skipped steps included. Return a promise and the
	 * flow stays pending until it settles; if it rejects, so does `next()` and
	 * the flow is not finished, so the user can try again.
	 */
	onFinish?: (output: FlowOutput<S>, data: FlowData<S>) => unknown;
	/** Where to start: any part of a saved snapshot, or just `{ step }`. */
	snapshot?: Partial<Snapshot<S>>;
	/**
	 * Follow a step that lives somewhere else, such as the URL. The flow starts
	 * there and goes there whenever the value changes, like `goTo`: `linear` and
	 * the guard still apply. When it cannot follow, `onInvalidStep` is called.
	 *
	 * @example
	 * useStepper({
	 *   step: params.step,
	 *   onChange: (snapshot) => snapshot.step !== params.step && router.push(snapshot.step),
	 *   onInvalidStep: (current) => router.replace(current),
	 * });
	 */
	step?: Id<S> | (string & {}) | null;
	/**
	 * Called when the flow cannot follow `step`: an unknown id, a step `linear`
	 * does not allow yet, or a move the guard refused. It receives the step the
	 * flow is on, so you can correct the source without adding a history entry.
	 */
	onInvalidStep?: (current: Id<S>) => void;
};

/** Values with no fields of their own to report an error on. */
type Leaf =
	| string
	| number
	| boolean
	| bigint
	| symbol
	| null
	| undefined
	| ((...args: never[]) => unknown)
	| { getTime: () => number }
	| { arrayBuffer: () => unknown };

type Join<K extends string | number, Rest extends string> = `${K}` | `${K}.${Rest}`;

/** Paths of a value's fields, joined with dots: `"email"`, `"address.zip"`, `"guests.0.name"`. Typed four levels deep. */
type Paths<T, Depth extends 0[] = []> = unknown extends T
	? string
	: T extends Leaf
		? never
		: Depth["length"] extends 4
			? string
			: T extends readonly (infer E)[]
				? Join<number, Paths<E, [...Depth, 0]>>
				: { [K in keyof T & (string | number)]: Join<K, Paths<T[K], [...Depth, 0]>> }[keyof T & (string | number)];

/**
 * The first message of each field, keyed by its path. `""` holds an issue about
 * the value as a whole.
 */
export type FieldErrors<T> = { readonly [P in Paths<T> | ""]?: string };

/**
 * One step of a flow, typed with its own data: what a component that renders
 * that step needs. The same object until something in it changes.
 */
export type StepHandle<S extends readonly Step[], I extends Id<S> = Id<S>> = {
	step: StepOf<S, I>;
	state: StepState;
	/** What the step holds as it was typed: drafts included. */
	data: Input<S, I> | undefined;
	/** What its schema produced, while the step is complete. */
	output: Output<S, I> | undefined;
	/** Issues from its last failed validation, until its data changes. */
	issues: ReadonlyArray<Issue> | undefined;
	/** The same issues by field: `errors.email`, `errors["address.zip"]`. Empty when there are none. */
	errors: FieldErrors<Input<S, I>>;
	/** A move of the flow is running. */
	isPending: boolean;
	/**
	 * Save `data` for this step, validate it, and move on, like the flow's
	 * `next()`. Refused with `"inactive"` unless this step is the current one, so
	 * a form never writes into another step.
	 */
	next: (data?: Input<S, I>) => Promise<Result<S>>;
	/** Save a draft for this step, current or not. */
	setData: (data: Input<S, I>) => void;
	/** Check this step's data against its schema without moving. */
	validate: () => Promise<ReadonlyArray<Issue> | undefined>;
};

/** An immutable view of a flow at one moment, plus the actions that change it. */
export type Stepper<S extends readonly Step[]> = {
	steps: S;
	current: S[number];
	/** Position of `current` in `steps`. */
	index: number;
	/**
	 * The steps of this flow as things stand, in order: without the ones `when`
	 * leaves out or an answered `next` branch skips. Until a branch is answered,
	 * the steps after it are included. Always holds `current`. The same array
	 * until the path changes.
	 */
	path: readonly S[number][];
	/** Position of `current` in `path`: "Step {position + 1} of {path.length}". */
	position: number;
	/** `current` is the first of `path`. */
	isFirst: boolean;
	/**
	 * The flow is `linear`: only `next()` moves forward. The primitives render a
	 * list of steps instead of tabs, so a binding that follows a flow owned
	 * elsewhere reads it here.
	 */
	isLinear: boolean;
	/**
	 * `next()` finishes the flow: a step whose `next` entry is `null`, or one without a branch and no step left
	 * after it. In a `linear` flow, also with every step before it complete.
	 */
	isLast: boolean;
	/** Position of `current` in `path`, from `0` (first) to `1` (last). */
	progress: number;
	/** What each step holds as it was typed: drafts included. Fill your fields from here. */
	data: FlowData<S>;
	/** What the schema of each complete step produced: transforms and defaults applied. */
	output: FlowOutput<S>;
	/** `true` while an async schema, guard or `onFinish` is running. */
	isPending: boolean;
	/** `next()` completed the last step and `onFinish` settled. `false` again as soon as the flow changes. */
	isFinished: boolean;
	state: (id: Id<S>) => StepState;
	/** Issues from the last failed validation of a step (the current one by default), until its data changes. */
	issues: (id?: Id<S>) => ReadonlyArray<Issue> | undefined;
	/** Whether `goTo(id)` is allowed right now. Does not run the guard. */
	canGoTo: (id: Id<S>) => boolean;
	/** One step with its own data, errors and actions, typed by its id. */
	step: <I extends Id<S>>(id: I) => StepHandle<S, I>;
	/** Run the handler of the current step. Exhaustive: a missing step is a type error. */
	match: <R>(handlers: { [I in Id<S>]: (step: StepOf<S, I>, data: Input<S, I> | undefined) => R }) => R;
	/**
	 * Check a step's data (the current step by default) against its schema
	 * without moving. Resolves with the issues, or `undefined` when it is valid;
	 * `issues(id)` returns the same until the data changes.
	 */
	validate: (id?: Id<S>) => Promise<ReadonlyArray<Issue> | undefined>;
	/**
	 * Save `data` for the current step, validate it, and move on. On the last
	 * step it completes the flow and resolves with `to: null`.
	 */
	next: (data?: unknown) => Promise<Result<S>>;
	/** Go back to the step you came from. Never validates. */
	prev: () => Promise<Result<S>>;
	/** Jump to a step. Does not validate; `linear` and the guard still apply. */
	goTo: (id: Id<S>) => Promise<Result<S>>;
	/**
	 * Save a draft. A complete step whose data changes is no longer complete; in
	 * a `linear` flow neither are the steps completed after it.
	 */
	setData: <I extends Id<S>>(id: I, data: Input<S, I>) => void;
	/** Back to the initial snapshot. Cancels a running move. */
	reset: () => void;
	/** Replace the state without validation or guards: resume a draft. To follow the URL, use the `step` option. */
	restore: (snapshot: Partial<Snapshot<S>>) => void;
	snapshot: () => Snapshot<S>;
};

/** A live flow: reads always return the latest state. Works without any framework. */
export type Flow<S extends readonly Step[]> = Stepper<S> & {
	/** The current immutable view. A new object after every change. */
	get: () => Stepper<S>;
	subscribe: (listener: () => void) => () => void;
	/** Replace the options. The hooks call this on every render. */
	setOptions: (options: Options<S>) => void;
	/** Cancel a running move and drop every listener. */
	destroy: () => void;
};
