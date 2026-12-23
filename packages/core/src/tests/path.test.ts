import { describe, expect, it, vi } from "vitest";
import { createStepper, type } from "../index";
import type { Options, StandardSchemaV1 } from "../types";

type Account = { type: "personal" | "team" };
/** Accepts an account with a `type`; rejects anything else on that field. */
const account: StandardSchemaV1<Account, Account> = {
	"~standard": {
		version: 1,
		vendor: "test",
		validate: (value) =>
			(value as Account | undefined)?.type
				? { value: value as Account }
				: {
						issues: [
							{ message: "Pick one", path: [{ key: "type" }] },
							{ message: "Later", path: ["type"] },
						],
					},
	},
};
const steps = [{ id: "account", schema: account }, { id: "team" }, { id: "payment" }] as const;
const ids = (path: readonly { id: string }[]) => path.map((step) => step.id);
const team: Options<typeof steps>["when"] = { team: (data) => data.account?.type === "team" };

describe("path without conditions", () => {
	it("is `steps` itself", async () => {
		const flow = createStepper(steps);
		expect(flow.path).toBe(flow.steps);
		await flow.next({ type: "team" });
		expect(flow.path).toBe(flow.steps);
		expect([flow.position, flow.progress]).toEqual([1, 0.5]);
	});
});

describe("when", () => {
	it("follows drafts, and keeps the same array until the path changes", () => {
		const flow = createStepper(steps, { when: team });
		const before = flow.path;
		expect(ids(before)).toEqual(["account", "payment"]);
		flow.setData("account", { type: "personal" });
		expect(flow.path).toBe(before);
		flow.setData("account", { type: "team" });
		expect(ids(flow.path)).toEqual(["account", "team", "payment"]);
	});

	it("next and prev skip the step, and position, progress and isLast follow", async () => {
		const flow = createStepper(steps, { when: team });
		await flow.next({ type: "personal" });
		expect(flow.current.id).toBe("payment");
		expect([flow.position, flow.progress, flow.isLast]).toEqual([1, 1, true]);
		await flow.prev();
		expect(flow.current.id).toBe("account");
		expect(flow.isFirst).toBe(true);
	});

	it("is last when every later step is left out", async () => {
		const onFinish = vi.fn();
		const flow = createStepper([{ id: "a", schema: type<{ more: boolean }>() }, { id: "extra" }], {
			when: { extra: (data) => data.a?.more },
			onFinish,
		});
		expect(flow.isLast).toBe(true);
		flow.setData("a", { more: true });
		expect(flow.isLast).toBe(false);
		await expect(flow.next({ more: false })).resolves.toMatchObject({ accepted: true, to: null });
		expect(onFinish).toHaveBeenCalledOnce();
	});

	it("refuses to jump to a step that is left out", async () => {
		const flow = createStepper(steps, { when: team });
		expect(flow.canGoTo("team")).toBe(false);
		await expect(flow.goTo("team")).resolves.toEqual({ accepted: false, reason: "policy" });
	});

	it("starts on the first step that is part of the flow", async () => {
		const flow = createStepper([{ id: "login" }, { id: "form" }, { id: "done" }], { when: { login: () => false } });
		expect(flow.current.id).toBe("form");
		expect(flow.isFirst).toBe(true);
		await expect(flow.prev()).resolves.toEqual({ accepted: false, reason: "boundary" });
		flow.restore({ step: "login" });
		expect(flow.current.id).toBe("form");
	});

	it("starts on an earlier step when nothing after a saved one applies", () => {
		const flow = createStepper(steps, { when: { payment: () => false }, snapshot: { step: "payment" } });
		expect(flow.current.id).toBe("team");
	});

	it("drops a step left out from state and output at once, keeps its data, and never submits it", async () => {
		const onFinish = vi.fn();
		const flow = createStepper(steps, { linear: true, when: team, onFinish });
		await flow.next({ type: "team" });
		await flow.next({ invites: 2 });
		await flow.goTo("account");
		flow.setData("account", { type: "personal" });
		expect(flow.state("team")).toBe("pending");
		expect(flow.output).not.toHaveProperty("team");
		expect(flow.data.team).toEqual({ invites: 2 });
		await flow.next();
		await flow.next({ card: 1 });
		expect(onFinish).toHaveBeenCalledWith(
			{ account: { type: "personal" }, payment: { card: 1 } },
			expect.objectContaining({ team: { invites: 2 } }),
		);
	});

	it("notifies when a value from outside changes the path, and only then", () => {
		let logged = false;
		const flow = createStepper([{ id: "login" }, { id: "form" }, { id: "done" }], {});
		const options = () => ({ when: { login: () => !logged } });
		flow.setOptions(options());
		expect(flow.path).toHaveLength(3);
		const listener = vi.fn();
		flow.subscribe(listener);
		flow.setOptions(options());
		expect(listener).not.toHaveBeenCalled();
		logged = true;
		flow.setOptions(options());
		expect(listener).toHaveBeenCalledOnce();
		// The step on screen stays until the user moves.
		expect(ids(flow.path)).toEqual(["login", "form", "done"]);
	});

	it("next leaves a step that stopped applying without validating or completing it", async () => {
		let guest = true;
		const flow = createStepper([{ id: "login", schema: account }, { id: "form" }], {
			linear: true,
			when: { login: () => guest },
		});
		guest = false;
		await expect(flow.next()).resolves.toMatchObject({ accepted: true, to: "form" });
		expect(flow.snapshot().complete).toEqual([]);
		expect(ids(flow.path)).toEqual(["form"]);
		await expect(flow.prev()).resolves.toMatchObject({ reason: "boundary" });
	});

	it("linear: goes to a step that joined the flow late instead of finishing without it", async () => {
		let company = false;
		const onFinish = vi.fn();
		const flow = createStepper([{ id: "a" }, { id: "tax" }, { id: "pay" }], {
			linear: true,
			when: { tax: () => company },
			onFinish,
		});
		await flow.next();
		expect(flow.current.id).toBe("pay");
		company = true;
		flow.setOptions({ linear: true, when: { tax: () => company }, onFinish });
		expect(flow.isLast).toBe(false);
		await expect(flow.next()).resolves.toMatchObject({ to: "tax" });
		expect(onFinish).not.toHaveBeenCalled();
		await flow.next();
		await expect(flow.next()).resolves.toMatchObject({ to: null });
		expect(onFinish).toHaveBeenCalledOnce();
	});

	it("linear: also when the step that joined late branches", async () => {
		let company = false;
		const options = (): Options<typeof abc> => ({
			linear: true,
			when: { a: () => company },
			next: { a: () => "c" },
		});
		const abc = [{ id: "a" }, { id: "b" }, { id: "c" }] as const;
		const flow = createStepper(abc, options());
		await flow.next();
		expect(flow.current.id).toBe("c");
		company = true;
		flow.setOptions(options());
		expect(flow.isLast).toBe(false);
		await expect(flow.next()).resolves.toMatchObject({ to: "a" });
	});

	it("linear: visits what a branch skipped once the step that branched is left out", async () => {
		let company = true;
		const options = (): Options<typeof abc> => ({
			linear: true,
			when: { a: () => company },
			next: { a: () => "c" },
		});
		const abc = [{ id: "a" }, { id: "b" }, { id: "c" }] as const;
		const flow = createStepper(abc, options());
		await flow.next();
		expect([flow.current.id, flow.isLast]).toEqual(["c", true]);
		company = false;
		flow.setOptions(options());
		expect([ids(flow.path), flow.isLast]).toEqual([["b", "c"], false]);
		await expect(flow.next()).resolves.toMatchObject({ to: "b" });
	});

	it("linear: walks a branch whose answer changed, even after jumping ahead", async () => {
		const flow = createStepper([{ id: "a", schema: type<boolean>() }, { id: "b" }, { id: "c" }, { id: "d" }], {
			linear: true,
			next: { a: (skip) => (skip ? "c" : "b") },
		});
		await flow.next(true);
		await flow.next();
		await flow.goTo("a");
		await flow.next(false);
		expect(flow.current.id).toBe("b");
		await flow.goTo("c");
		await flow.next();
		expect([flow.current.id, flow.isLast]).toEqual(["d", false]);
		await expect(flow.next()).resolves.toMatchObject({ to: "b" });
	});

	describe("a destination that stops applying while the guard waits", () => {
		const abc = [{ id: "a" }, { id: "b" }, { id: "c" }] as const;
		/** The first answer waits until `change` ran. */
		async function during(action: "next" | "prev" | "goTo", start: "a" | "c", history: "b"[] = []) {
			const guard = vi.fn(async () => {});
			const flow = createStepper(abc, {
				guard,
				when: { b: (data) => data.b !== "off" },
				snapshot: { step: start, history },
			});
			const move = action === "goTo" ? flow.goTo("b") : flow[action]();
			flow.setData("b", "off");
			return { result: await move, flow, asked: guard.mock.calls.map(([context]: any) => context.to?.id) };
		}

		it("next goes on to the following one, and asks the guard about it", async () => {
			const { result, flow, asked } = await during("next", "a");
			expect(result).toMatchObject({ accepted: true, to: "c" });
			expect([flow.current.id, asked]).toEqual(["c", ["b", "c"]]);
		});

		it("prev goes back to the one before", async () => {
			const { result, asked } = await during("prev", "c", ["b"]);
			expect([result, asked]).toMatchObject([{ accepted: true, to: "a" }, ["b", "a"]]);
		});

		it("goTo is refused", async () => {
			const { result, flow } = await during("goTo", "a");
			expect(result).toEqual({ accepted: false, reason: "policy" });
			expect([flow.current.id, flow.isPending]).toEqual(["a", false]);
		});
	});

	it("does not validate a restored step that is left out when finishing", async () => {
		const flow = createStepper([{ id: "a", schema: account }, { id: "b" }], {
			when: { a: () => false },
			snapshot: { step: "b", complete: ["a"] },
		});
		await expect(flow.next()).resolves.toMatchObject({ to: null });
	});
});

describe("path with branches", () => {
	const next: Options<typeof steps>["next"] = { account: (data) => (data.type === "team" ? "team" : "payment") };

	it("shows every later step until the branch is answered", async () => {
		const flow = createStepper(steps, { next });
		expect(ids(flow.path)).toEqual(["account", "team", "payment"]);
		await flow.next({ type: "personal" });
		expect(ids(flow.path)).toEqual(["account", "payment"]);
		expect(flow.progress).toBe(1);
	});

	it("keeps the later steps when the person jumps out of an unanswered branch", async () => {
		const flow = createStepper(steps, { next });
		await flow.goTo("payment");
		expect(ids(flow.path)).toEqual(["account", "team", "payment"]);
	});

	it("shows every later step again while the answer is being changed", async () => {
		const flow = createStepper(steps, { next });
		await flow.next({ type: "personal" });
		flow.setData("account", { type: "team" });
		expect(ids(flow.path)).toEqual(["account", "team", "payment"]);
	});

	it("ends where the flow ends", async () => {
		const flow = createStepper([{ id: "form" }, { id: "approved" }, { id: "rejected" }], {
			next: { form: () => "approved", approved: null, rejected: null },
		});
		await flow.next();
		expect(ids(flow.path)).toEqual(["form", "approved"]);
		expect([flow.progress, flow.isLast]).toEqual([1, true]);
	});

	it("follows the history of a restored flow, which has no output yet", () => {
		const flow = createStepper(steps, {
			next,
			snapshot: { step: "payment", history: ["account"], complete: ["account"] },
		});
		expect(ids(flow.path)).toEqual(["account", "payment"]);
	});

	it("always holds the current step", async () => {
		const flow = createStepper(steps, { next });
		await flow.next({ type: "personal" });
		await flow.goTo("team");
		expect(ids(flow.path)).toEqual(["account", "team", "payment"]);
		expect(flow.position).toBe(1);
	});

	it("moves on from a target that `when` leaves out", async () => {
		const flow = createStepper(steps, { next: { account: () => "team" }, when: { team: () => false } });
		await expect(flow.next({ type: "team" })).resolves.toMatchObject({ to: "payment" });
	});

	it("does not throw while rendering when a branch does", async () => {
		let broken = false;
		const flow = createStepper(steps, {
			next: {
				account: () => {
					if (broken) throw new Error("no");
					return "payment";
				},
			},
		});
		await flow.next({ type: "team" });
		broken = true;
		flow.setData("payment", 1);
		expect(ids(flow.path)).toEqual(["account", "payment"]);
	});
});

describe("step", () => {
	it("reads and writes one step", async () => {
		const flow = createStepper(steps);
		const handle = flow.step("account");
		expect(handle).toMatchObject({ step: steps[0], state: "current", data: undefined, errors: {}, isPending: false });
		await handle.next();
		expect(flow.step("account").errors.type).toBe("Pick one");
		expect(flow.step("account").issues).toHaveLength(2);
		handle.setData({ type: "team" });
		expect(flow.step("account").errors).toEqual({});
		await handle.next();
		expect(flow.step("account")).toMatchObject({ state: "complete", output: { type: "team" } });
	});

	it("never writes into another step", async () => {
		const flow = createStepper(steps);
		const first = flow.step("account");
		await first.next({ type: "team" });
		await expect(first.next({ type: "personal" })).resolves.toEqual({ accepted: false, reason: "inactive" });
		expect(flow.data).toEqual({ account: { type: "team" } });
	});

	it("is the same object until something in it changes", () => {
		const flow = createStepper(steps);
		const handle = flow.step("account");
		flow.setData("payment", 1);
		expect(flow.step("account")).toBe(handle);
		flow.setData("account", { type: "team" });
		expect(flow.step("account")).not.toBe(handle);
	});

	it("joins nested paths, keeps the first message and holds whole-value issues under an empty key", async () => {
		const schema = {
			"~standard": {
				version: 1,
				vendor: "test",
				validate: () => ({
					issues: [
						{ message: "zip", path: ["guests", 0, { key: "zip" }] },
						{ message: "whole" },
						{ message: "own", path: ["constructor"] },
					],
				}),
			},
		} as StandardSchemaV1<Record<string, unknown>>;
		const flow = createStepper([{ id: "a", schema }]);
		await flow.step("a").validate();
		expect({ ...flow.step("a").errors }).toEqual({ "guests.0.zip": "zip", "": "whole", constructor: "own" });
	});

	it("has no inherited fields in `errors`, with or without issues", () => {
		const { errors } = createStepper([{ id: "a", schema: type<{ constructor: string }>() }]).step("a");
		expect(errors.constructor).toBeUndefined();
	});

	it("fails for an unknown id", () => {
		// @ts-expect-error unknown step id
		expect(() => createStepper(steps).step("nope")).toThrow("SZ102");
	});
});

it("type() accepts any value and passes it through", async () => {
	const flow = createStepper([{ id: "plan", schema: type<"free" | "pro">() }]);
	await flow.next("pro");
	expect(flow.output.plan).toBe("pro");
});
