import { fail } from "./dev";
import type {
	Flow,
	FlowData,
	FlowOutput,
	GuardContext,
	Id,
	Issue,
	Options,
	Result,
	Snapshot,
	Step,
	StepHandle,
	Stepper,
	UniqueStepIds,
} from "./types";

type State<S extends readonly Step[]> = {
	index: number;
	history: readonly Id<S>[];
	data: FlowData<S>;
	/** In the order they were completed, which `linear` relies on. */
	complete: readonly Id<S>[];
	/** What the schema produced for complete steps. Steps restored from a snapshot have none until the flow finishes. */
	output: FlowOutput<S>;
	/** Failed checks remember the exact value they judged, so any later write makes them stale. */
	issues: Readonly<Record<string, { value: unknown; issues: ReadonlyArray<Issue> }>>;
	pending: boolean;
	finished: boolean;
};

const isPromise = <T>(value: T | Promise<T>): value is Promise<T> =>
	typeof (value as { then?: unknown } | undefined)?.then === "function";

/** Step id -> position. Checked and built once per step list, however many flows are created from it. */
const indexes = new WeakMap<readonly Step[], Map<string, number>>();
function index(steps: readonly Step[]) {
	let positions = indexes.get(steps);
	if (!positions) {
		if (!steps.length) fail("SZ103", "A flow needs at least one step.");
		positions = new Map();
		for (const step of steps) {
			if (positions.has(step.id)) fail("SZ103", `Duplicate step id "${step.id}".`);
			positions.set(step.id, positions.size);
		}
		indexes.set(steps, positions);
	}
	return positions;
}

/**
 * Which steps `when` keeps, as one character per step: "1" or "0". Empty when
 * there are no conditions. For bindings: read inside a reactive computation, it
 * follows whatever the conditions read.
 */
export function included<S extends readonly Step[]>(steps: S, when: Options<S>["when"], data: FlowData<S>): string {
	if (!when) return "";
	let key = "";
	for (const step of steps) {
		const test = when[step.id as Id<S>];
		key += !test || test(data) ? "1" : "0";
	}
	return key;
}

/** For bindings: the same conditions, each one run by `untrack`, so the flow never subscribes its caller to them. */
export function untrackWhen<S extends readonly Step[]>(
	when: Options<S>["when"],
	untrack: <T>(read: () => T) => T,
): Options<S>["when"] {
	if (!when) return when;
	const result: Record<string, unknown> = {};
	for (const id in when) {
		const test = when[id as Id<S>];
		if (test) result[id] = (data: FlowData<S>) => untrack(() => test(data));
	}
	return result as Options<S>["when"];
}

/** No prototype, here and in `byField`: a field may be called "constructor". */
const NO_ERRORS: Record<string, string> = Object.freeze(Object.create(null));

/** The first message of each field, by its path. */
function byField(issues: ReadonlyArray<Issue> | undefined): Record<string, string> {
	if (!issues) return NO_ERRORS;
	const errors: Record<string, string> = Object.create(null);
	for (const { path = [], message } of issues) {
		const field = path.map((part) => String(typeof part === "object" ? part.key : part)).join(".");
		errors[field] ??= message;
	}
	return errors;
}

/** A running move. The `AbortController` only exists when a guard was handed its signal. */
type Move = {
	cancelled?: boolean;
	controller?: AbortController;
	/** Settles the move's promise as cancelled at once, whatever it is still waiting on. */
	settle?: () => void;
};

/**
 * Create a flow. This is the whole state machine: the React hooks, tests and
 * agents all drive this same object.
 *
 * @example
 * const flow = createStepper([{ id: "cart" }, { id: "payment" }]);
 * await flow.next({ items: 2 });
 * flow.current.id; // "payment"
 */
export function createStepper<const S extends readonly Step[] & UniqueStepIds<S>>(
	steps: S,
	options?: Options<S>,
): Flow<S>;
export function createStepper<const S extends readonly Step[]>(steps: S, options: Options<S> = {}): Flow<S> {
	type I = Id<S>;
	const positions = index(steps);
	const position = (id: string) => positions.get(id) ?? fail("SZ102", `Step "${id}" not found.`);
	const known = (id: unknown): id is I => positions.has(id as string);

	/** The steps `when` keeps for this data: see `included`. */
	const keep = (data: FlowData<S>) => included(steps, options.when, data);
	const kept = (at: number, key: string) => key[at] !== "0";
	/**
	 * The first step from `at` on that is part of the flow, or `null` at its end.
	 * A step left out hands over to the one after it, unless it is an ending.
	 */
	function onward(at: number, key: string): number | null {
		for (let to = at; to < steps.length; to++) {
			if (kept(to, key)) return to;
			if (options.next?.[steps[to].id as I] === null) return null;
		}
		return null;
	}
	/** The closest step before `at` that is part of the flow. */
	function before(at: number, key: string): number | undefined {
		for (let to = at - 1; to >= 0; to--) if (kept(to, key)) return to;
	}
	/** Where a flow told to start at `at` starts: the closest step that is part of it. */
	const settle = (at: number, key: string) => onward(at, key) ?? before(at, key) ?? at;

	/** Saved snapshots can outlive the flow that wrote them: drop what no longer exists. */
	const read = (snapshot: Partial<Snapshot<S>> = {}): State<S> => ({
		index: settle(positions.get(snapshot.step as string) ?? 0, keep(snapshot.data ?? {})),
		history: (snapshot.history ?? []).filter(known),
		data: { ...snapshot.data },
		complete: (snapshot.complete ?? []).filter(known),
		output: {},
		issues: {},
		pending: false,
		finished: false,
	});

	const initial = options.snapshot;
	const listeners = new Set<() => void>();
	let state = read(initial);

	/** `linear`: completed steps can be revisited; everything else is reached through `next()`. */
	const allowed = (id: I, at = state, key = keep(at.data)) =>
		steps[at.index].id === id || (kept(position(id), key) && (!options.linear || at.complete.includes(id)));

	// `step` wins over the snapshot when the policy allows it: a deep link cannot skip validation.
	if (known(options.step) && allowed(options.step)) state = { ...state, index: position(options.step) };
	/** The last `options.step` acted upon, so a stale value re-rendered by its owner is not followed twice. */
	let followed: Options<S>["step"] = steps[state.index].id;
	let view: Stepper<S> | undefined;
	/** The running move, if any. Cancelling it is how `reset`, `restore` and `destroy` interrupt. */
	let running: Move | undefined;
	function cancel() {
		if (running) {
			running.cancelled = true;
			running.controller?.abort();
			running.settle?.();
			running = undefined;
		}
	}

	const snapshot = (): Snapshot<S> => ({
		step: steps[state.index].id,
		history: [...state.history],
		data: state.data,
		complete: [...state.complete],
	});

	/** Publish a new state. `changed` is false for `pending` and `issues`, which are not worth persisting. */
	function set(next: State<S>, changed = true) {
		state = next;
		view = undefined;
		for (const listener of listeners) listener();
		if (changed) options.onChange?.(snapshot());
	}

	function replace(next: Partial<Snapshot<S>> | undefined, from?: State<S>) {
		cancel();
		const fresh = read(next);
		// `restore` keeps what was already validated, as long as the data is the same.
		if (from) {
			for (const id of fresh.complete) {
				if (id in from.output && Object.is(fresh.data[id], from.data[id])) fresh.output[id] = from.output[id];
			}
		}
		set(fresh);
	}

	/** The recorded issues without one step's. Most moves have nothing to clear and keep the same object. */
	function cleared(id: I) {
		if (!(id in state.issues)) return state.issues;
		const { [id]: _checked, ...rest } = state.issues;
		return rest;
	}

	/** Remember what a standalone check found. Valid with nothing recorded is no change to publish. */
	function record(id: I, value: unknown, issues?: ReadonlyArray<Issue>) {
		if (issues) set({ ...state, issues: { ...state.issues, [id]: { value, issues } } }, false);
		else if (id in state.issues) set({ ...state, issues: cleared(id) }, false);
		return issues;
	}

	const check = (id: I, value: unknown) => steps[position(id)].schema?.["~standard"].validate(value) ?? { value };

	/**
	 * A step whose data changed is no longer complete. In a linear flow neither
	 * are the steps completed after it: they are reached through `next()` again.
	 */
	function stale(id: I): State<S> {
		const at = state.complete.indexOf(id);
		if (at === -1) return state;
		const complete = options.linear ? state.complete.slice(0, at) : state.complete.filter((done) => done !== id);
		const output: FlowOutput<S> = {};
		for (const done of complete) if (done in state.output) output[done] = state.output[done];
		return { ...state, complete, output };
	}

	/**
	 * The steps the answers lead through, from the first step along `next` and
	 * `when`. A branch runs on its step's output, so a branching step without one
	 * (not validated yet, or restored) leaves the rest unknown: `undefined`, and
	 * no step counts as off the path.
	 *
	 * With `walk` (the steps walked so far, and the complete ones) there is always
	 * an answer: where the flow went from that step if it was completed, or else
	 * every step after it. A jump out of an unanswered step answers nothing.
	 */
	function route(
		output: FlowOutput<S>,
		data: FlowData<S>,
		key: string,
		walk?: { trail: readonly I[]; complete: readonly I[] },
	): Set<I> | undefined {
		const on = new Set<I>();
		let at = onward(0, key);
		while (at !== null) {
			const id: I = steps[at].id;
			// A branch back to an earlier step closes a loop: the whole path has been walked.
			if (on.has(id)) break;
			on.add(id);
			const branch: ((data: never, flow: FlowData<S>) => I | null) | null | undefined = options.next?.[id];
			if (branch === null) break;
			if (!branch) {
				at = onward(at + 1, key);
				continue;
			}
			if (id in output) {
				try {
					const to: I | null = branch(output[id] as never, data);
					at = to == null ? null : onward(position(to), key);
					continue;
				} catch (error) {
					// A move reports it. Rendering the path must not: treat the branch as unanswered.
					if (!walk) throw error;
				}
			}
			if (!walk) return undefined;
			const { trail, complete } = walk;
			const walked = complete.includes(id) ? trail.lastIndexOf(id) : -1;
			if (walked !== -1 && walked < trail.length - 1) {
				at = onward(position(trail[walked + 1]), key);
				continue;
			}
			const from = position(id);
			for (const [rest, step] of steps.entries()) if (rest > from && kept(rest, key)) on.add(step.id);
			break;
		}
		return on;
	}

	/** The last path shown, handed out again while its steps are the same. */
	let shown: readonly S[number][] = steps;
	function pathOf(at: State<S>, key: string): readonly S[number][] {
		if (!options.next && !key) {
			shown = steps;
			return shown;
		}
		const current: I = steps[at.index].id;
		const on = route(at.output, at.data, key, {
			trail: [...at.history, current],
			complete: at.complete,
		}) as Set<I>;
		const path = [...on].map((id) => steps[position(id)]);
		// The step on screen stays until the user moves, even one the answers no longer lead through.
		if (!on.has(current)) {
			const after = path.findIndex((step) => position(step.id) > at.index);
			path.splice(after === -1 ? path.length : after, 0, steps[at.index]);
		}
		if (path.length !== shown.length || path.some((step, index) => step !== shown[index])) shown = path;
		return shown;
	}

	/**
	 * `linear` only: a step of the path behind the user that is not complete: it
	 * joined late, another answer leads through it, or its data was changed from a
	 * later step. `next()` goes there instead of finishing without it.
	 */
	const missed = (path: Iterable<I>, complete: readonly I[], current: I): I | undefined => {
		if (options.linear) for (const id of path) if (id !== current && !complete.includes(id)) return id;
	};

	/** Where a move leads: a position, `null` to finish, or `undefined` when there is no longer anywhere to go. */
	type Target = (output: unknown, data: FlowData<S>, key: string) => number | null | undefined;

	/**
	 * Every move goes through here: optional validation, the guard, then one commit.
	 */
	/**
	 * A move resolves as soon as it is cancelled, even if its schema or guard never settles: the
	 * work goes on in the background (the guard's `signal` is aborted) and its outcome is dropped.
	 */
	function move(
		direction: GuardContext<S>["direction"],
		target: Target,
		validate = false,
		...write: [value?: unknown]
	): Promise<Result<S>> {
		if (running) return Promise.resolve({ accepted: false, reason: "pending" });
		const self: Move = {};
		running = self;
		const work = run(self, direction, target, validate, ...write);
		// Nothing was awaited: the move is already over, and no promise is needed to race it.
		if (running !== self) return work;
		return new Promise<Result<S>>((resolve, reject) => {
			self.settle = () => resolve({ accepted: false, reason: "cancelled" });
			work.then(resolve, (error) =>
				self.cancelled ? resolve({ accepted: false, reason: "cancelled" }) : reject(error),
			);
		});
	}

	async function run(
		self: Move,
		direction: GuardContext<S>["direction"],
		target: Target,
		validate = false,
		...write: [value?: unknown]
	): Promise<Result<S>> {
		const from = state.index;
		const id: I = steps[from].id;
		const merge = (): FlowData<S> => (write.length ? { ...state.data, [id]: write[0] } : state.data);
		/**
		 * Only a real promise is awaited and makes the flow pending: synchronous
		 * schemas and guards never flicker, and cost no extra microtasks.
		 */
		const wait = <T>(value: T | Promise<T>) => {
			if (!state.pending) set({ ...state, pending: true }, false);
			return value;
		};
		try {
			const value = merge()[id];
			let output: unknown = value;
			// A step `when` left out while it was on screen has nothing to complete: `next()` only moves on.
			const completes = validate && kept(from, keep(merge()));
			const outputs: FlowOutput<S> = {};
			/** Keep the rejected draft and its issues together, so the UI can show both. */
			const reject = (step: I, judged: unknown, issues: ReadonlyArray<Issue>): Result<S> => {
				set({
					...stale(step),
					data: merge(),
					issues: { ...state.issues, [step]: { value: judged, issues } },
					pending: false,
				});
				return { accepted: false, reason: "invalid", issues };
			};
			if (completes) {
				let checked = check(id, value);
				if (isPromise(checked)) checked = await wait(checked);
				if (self.cancelled) return { accepted: false, reason: "cancelled" };
				if (checked.issues) return reject(id, value, checked.issues);
				output = checked.value;
			}
			let to: number | null;
			/** Destinations the guard has allowed. */
			const asked = new Set<number | null>();
			// Usually one round. When `when` changes its mind while the guard is waiting, the move is
			// aimed again, and the guard is asked about the new destination.
			for (;;) {
				const key = keep(merge());
				const aim = target(output, merge(), key);
				if (aim === undefined) return { accepted: false, reason: direction === "goTo" ? "policy" : "boundary" };
				to = aim;
				if (validate && to === null) {
					// Steps completed in an earlier session came back without their output: validate them once more.
					for (const done of state.complete) {
						if (done === id || done in state.output || done in outputs || !kept(position(done), key)) continue;
						let checked = check(done, state.data[done]);
						if (isPromise(checked)) checked = await wait(checked);
						if (self.cancelled) return { accepted: false, reason: "cancelled" };
						if (checked.issues) return reject(done, state.data[done], checked.issues);
						outputs[done] = checked.value as never;
					}
					const data = merge();
					const all = { ...state.output, ...outputs, ...(completes ? { [id]: output } : {}) };
					const walk = { trail: [...state.history, id], complete: state.complete };
					const back = missed(route(all, data, keep(data), walk) ?? [], state.complete, id);
					if (back !== undefined) to = position(back);
				}
				if (!options.guard || asked.has(to)) break;
				asked.add(to);
				self.controller ??= new AbortController();
				let allowed = options.guard({
					from: steps[from],
					to: to === null ? null : steps[to],
					direction,
					data: merge(),
					signal: self.controller.signal,
				});
				if (isPromise(allowed)) allowed = await wait(allowed);
				if (self.cancelled) return { accepted: false, reason: "cancelled" };
				if (allowed === false) return { accepted: false, reason: "guard" };
				if (keep(merge()) === key) break;
			}

			const data = merge();
			const back = to === null ? -1 : state.history.lastIndexOf(steps[to].id);
			let all: FlowOutput<S> = validate
				? { ...state.output, ...outputs, ...(completes ? { [id]: output } : {}) }
				: state.output;
			let complete = completes && !state.complete.includes(id) ? [...state.complete, id] : state.complete;
			// A new answer can send the flow another way. The steps it no longer leads through stop being
			// complete and leave the output, so `onFinish` never submits them, but keep their data: going
			// back that way finds them filled in.
			const key = keep(data);
			const on = validate ? route(all, data, key) : undefined;
			const leads = (done: I) => (on ? on.has(done) : kept(position(done), key));
			if (validate && !complete.every(leads)) {
				complete = complete.filter(leads);
				const kept: FlowOutput<S> = {};
				for (const done of complete) if (done in all) kept[done] = all[done];
				all = kept;
			}
			set({
				index: to ?? from,
				// Returning to a visited step rewinds the trail. Moving anywhere else extends it,
				// except `prev()` without a trail (a flow resumed mid-way), which leaves it empty.
				history:
					back !== -1
						? state.history.slice(0, back)
						: direction === "prev"
							? []
							: to === null
								? state.history
								: [...state.history, id],
				data,
				complete,
				output: all,
				issues: validate ? cleared(id) : state.issues,
				pending: false,
				finished: false,
			});
			if (to === null) {
				const done = options.onFinish?.(all, data);
				if (isPromise(done)) await wait(done);
				if (self.cancelled) return { accepted: false, reason: "cancelled" };
				set({ ...state, pending: false, finished: true }, false);
			}
			return { accepted: true, to: to === null ? null : steps[to].id, data };
		} catch (error) {
			// A guard that passes `signal` to `fetch` rejects with `AbortError` when the move is
			// cancelled. That is the cancellation, not a failure of the caller's.
			if (self.cancelled) return { accepted: false, reason: "cancelled" };
			throw error;
		} finally {
			if (running === self) {
				running = undefined;
				if (state.pending) set({ ...state, pending: false }, false);
			}
		}
	}

	const actions = {
		next: (...data: [data?: unknown]): Promise<Result<S>> =>
			state.finished
				? Promise.resolve({ accepted: false, reason: "finished" })
				: move(
						"next",
						(output, all, key) => {
							const { index } = state;
							const branch = options.next?.[steps[index].id as I];
							// Left out by `when`: there is no output to branch on.
							if (!kept(index, key)) return onward(index, key);
							// A `null` entry, or a branch that returns `null`, ends the flow at this step.
							if (branch === null) return null;
							if (!branch) return onward(index + 1, key);
							const to = branch(output as never, all);
							return to == null ? null : onward(position(to), key);
						},
						true,
						...data,
					),
		// Not `async`: returning `move()` from an async function would cost extra microtasks per move.
		prev: (): Promise<Result<S>> => {
			const target = (key: string) => {
				const walked = state.history.filter((id) => kept(position(id), key)).at(-1);
				return walked === undefined ? before(state.index, key) : position(walked);
			};
			return target(keep(state.data)) === undefined
				? Promise.resolve({ accepted: false, reason: "boundary" })
				: move("prev", (_output, _data, key) => target(key));
		},
		goTo: (id: I): Promise<Result<S>> => {
			const to = position(id);
			if (to === state.index) return Promise.resolve({ accepted: true, to: id, data: state.data });
			return allowed(id)
				? move("goTo", (_output, _data, key) => (kept(to, key) ? to : undefined))
				: Promise.resolve({ accepted: false, reason: "policy" });
		},
		setData: (id: I, data: unknown) => {
			position(id);
			if (Object.is(state.data[id], data)) return;
			set({ ...stale(id), data: { ...state.data, [id]: data }, finished: false });
		},
		validate: (id: I = steps[state.index].id): Promise<ReadonlyArray<Issue> | undefined> => {
			const value = state.data[id];
			const checked = check(id, value);
			// A synchronous schema records its issues before `validate()` returns.
			return isPromise(checked)
				? checked.then((result) => record(id, value, result.issues))
				: Promise.resolve(record(id, value, checked.issues));
		},
		reset: () => replace(initial),
		restore: (next: Partial<Snapshot<S>>) => replace({ ...snapshot(), ...next }, state),
		snapshot,
	};

	/** The actions of a step's handle never change. Its state does: the last one is handed out while it holds. */
	const bound = new Map<I, Pick<StepHandle<S, I>, "next" | "setData" | "validate">>();
	const handles = new Map<I, StepHandle<S, I>>();
	function handle(id: I, now: Omit<StepHandle<S, I>, "errors" | "next" | "setData" | "validate">): StepHandle<S, I> {
		const last = handles.get(id);
		if (last && (Object.keys(now) as (keyof typeof now)[]).every((key) => Object.is(last[key], now[key]))) return last;
		let own = bound.get(id);
		if (!own) {
			own = {
				next: (...data) =>
					steps[state.index].id === id
						? actions.next(...data)
						: Promise.resolve({ accepted: false, reason: "inactive" }),
				setData: (data) => actions.setData(id, data),
				validate: () => actions.validate(id),
			};
			bound.set(id, own);
		}
		const next = { ...now, errors: byField(now.issues), ...own } as StepHandle<S, I>;
		handles.set(id, next);
		return next;
	}

	/** `output` without the steps `when` leaves out now. The same object while neither changes. */
	let trimmed: { from: FlowOutput<S>; key: string; output: FlowOutput<S> } | undefined;
	function outputOf(output: FlowOutput<S>, key: string): FlowOutput<S> {
		const ids = Object.keys(output) as I[];
		if (ids.every((id) => kept(position(id), key))) return output;
		if (trimmed?.from !== output || trimmed.key !== key) {
			const rest: FlowOutput<S> = {};
			for (const id of ids) if (kept(position(id), key)) rest[id] = output[id];
			trimmed = { from: output, key, output: rest };
		}
		return trimmed.output;
	}

	/** Follow `options.step`. When it cannot be followed, `onInvalidStep` says where the flow really is. */
	function follow() {
		const want = options.step;
		if (want == null || want === steps[state.index].id) return;
		const restate = () => options.onInvalidStep?.(steps[state.index].id);
		if (known(want)) actions.goTo(want).then((result) => result.accepted || restate());
		else restate();
	}

	/** What `when` kept for the view on hand. */
	let viewKey = "";
	// Every subscriber reads the view on every change: keep the hot path a one-liner the engine can inline.
	const get = (): Stepper<S> => view ?? build();
	function build(): Stepper<S> {
		// Each view closes over the state it was built from, so a retained view never changes.
		const at = state;
		const { index, data, complete, issues, pending } = at;
		const current = steps[index];
		const key = keep(data);
		const path = pathOf(at, key);
		const place = path.indexOf(current);
		const output = outputOf(at.output, key);
		const entry = options.next?.[current.id as I];
		const ends = kept(index, key)
			? entry === null || (!entry && onward(index + 1, key) === null)
			: onward(index, key) === null;
		viewKey = key;
		const stateOf = (id: I) =>
			id === current.id ? "current" : complete.includes(id) && kept(position(id), key) ? "complete" : "pending";
		const issuesOf = (id: I = current.id) => {
			const entry = issues[id];
			return entry && Object.is(entry.value, data[id]) ? entry.issues : undefined;
		};
		view = {
			...actions,
			steps,
			current,
			index,
			path,
			position: place,
			isFirst: !place,
			isLinear: !!options.linear,
			isLast:
				ends &&
				missed(
					path.map((step) => step.id),
					complete,
					current.id,
				) === undefined,
			progress: path.length > 1 ? place / (path.length - 1) : 1,
			data,
			output,
			isPending: pending,
			isFinished: at.finished,
			state: stateOf,
			issues: issuesOf,
			canGoTo: (id) => !pending && positions.has(id) && allowed(id, at, key),
			step: <T extends I>(id: T) =>
				handle(id, {
					step: steps[position(id)] as never,
					state: stateOf(id),
					data: data[id],
					output: output[id],
					issues: issuesOf(id),
					isPending: pending,
				}) as unknown as StepHandle<S, T>,
			match: (handlers) => handlers[current.id as I](current as never, data[current.id as I]),
		};
		return view;
	}

	/** Whether the options now lead through other steps than the ones a view shows. */
	function moved({ path }: Stepper<S>) {
		if (!options.when && !options.next && !viewKey) return path !== steps;
		const key = keep(state.data);
		return key !== viewKey || pathOf(state, key) !== path;
	}

	const store = {
		get,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		setOptions(next: Options<S>) {
			const policy = options.linear;
			options = next;
			// `canGoTo` depends on the policy, and the path on conditions and branches that may read values
			// from outside the flow: rebuild the view when what it shows changed.
			if (next.linear !== policy || (view && moved(view))) set(state, false);
			if (next.step !== followed) {
				followed = next.step;
				follow();
			}
		},
		destroy() {
			cancel();
			// A move it interrupted no longer reaches its `finally`: the last view must not stay pending.
			if (state.pending) set({ ...state, pending: false }, false);
			listeners.clear();
		},
	};
	// Reads fall through to the latest view, so `flow.current` is always up to date.
	return new Proxy(store, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : get()[key as keyof Stepper<S>]),
	}) as Flow<S>;
}
