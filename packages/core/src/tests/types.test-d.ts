import { expectTypeOf } from "vitest";
import { createStepper } from "../stepper";
import { type } from "../type";
import type { Result, StandardSchemaV1, Step, UniqueStepIds } from "../types";

declare const account: StandardSchemaV1<{ email: string }, { email: string; type: "personal" | "team" }>;
const steps = [
	{ id: "account", title: "Account", schema: account },
	{ id: "team", title: "Team" },
] as const;

const flow = createStepper(steps, {
	next: {
		account: (data) => {
			// Branches receive the schema's output.
			expectTypeOf(data).toEqualTypeOf<{ email: string; type: "personal" | "team" }>();
			return data.type === "team" ? "team" : "account";
		},
		team: (data) => {
			expectTypeOf(data).toEqualTypeOf<unknown>();
			return "account";
		},
	},
	guard: ({ from, to }) => {
		expectTypeOf(from.id).toEqualTypeOf<"account" | "team">();
		expectTypeOf(to).toEqualTypeOf<(typeof steps)[number] | null>();
	},
});

expectTypeOf(flow.current.id).toEqualTypeOf<"account" | "team">();
// Stored data is the schema's input; steps without a schema are unknown.
expectTypeOf(flow.data.account).toEqualTypeOf<{ email: string } | undefined>();
expectTypeOf(flow.data.team).toEqualTypeOf<unknown>();
expectTypeOf(flow.next()).resolves.toEqualTypeOf<Result<typeof steps>>();
flow.setData("account", { email: "ada@example.com" });
// @ts-expect-error the data must match the step's schema input
flow.setData("account", { email: 1 });
// @ts-expect-error unknown step id
flow.goTo("payment");
// @ts-expect-error a branch must return a known id
createStepper(steps, { next: { account: () => "nope" } });
// @ts-expect-error match is exhaustive
flow.match({ account: () => 1 });
expectTypeOf(
	flow.match({
		account: (step, data) => {
			expectTypeOf(step.title).toEqualTypeOf<"Account">();
			expectTypeOf(data).toEqualTypeOf<{ email: string } | undefined>();
			return 1;
		},
		team: () => 2,
	}),
).toEqualTypeOf<number>();
expectTypeOf(flow.isLast).toEqualTypeOf<boolean>();
// `step` takes any string: it usually comes from a URL.
createStepper(steps, { step: "team" });
createStepper(steps, { step: new URLSearchParams("").get("step") });
// Output is what the schemas produce; `onFinish` gets it first, then the data as typed.
expectTypeOf(flow.output.account).toEqualTypeOf<{ email: string; type: "personal" | "team" } | undefined>();
expectTypeOf(flow.isFinished).toEqualTypeOf<boolean>();
expectTypeOf(flow.validate("team")).resolves.toEqualTypeOf<ReadonlyArray<StandardSchemaV1.Issue> | undefined>();
createStepper(steps, {
	onFinish: async (output, data) => {
		expectTypeOf(output.account?.type).toEqualTypeOf<"personal" | "team" | undefined>();
		expectTypeOf(data.account).toEqualTypeOf<{ email: string } | undefined>();
	},
});

// Steps handles, typed by id.
const nested = createStepper([
	{ id: "guest", schema: type<{ email: string; address: { zip: string }; tags: string[]; born: Date }>() },
	{ id: "plan", schema: type<"free" | "pro">() },
	{ id: "review" },
]);
const guest = nested.step("guest");
expectTypeOf(guest.data?.email).toEqualTypeOf<string | undefined>();
expectTypeOf(guest.errors.email).toEqualTypeOf<string | undefined>();
expectTypeOf(guest.errors["address.zip"]).toEqualTypeOf<string | undefined>();
expectTypeOf(guest.errors["tags.0"]).toEqualTypeOf<string | undefined>();
expectTypeOf(guest.errors[""]).toEqualTypeOf<string | undefined>();
// @ts-expect-error not a field
guest.errors.emial;
// @ts-expect-error a date has no fields
guest.errors["born.getTime"];
// @ts-expect-error the data must match the step's schema input
guest.next({ email: "ada@example.com" });
nested.step("plan").next("pro");
// @ts-expect-error not a plan
nested.step("plan").next("gold");
expectTypeOf(nested.step("review").data).toEqualTypeOf<unknown>();
nested.step("review").errors.anything;
expectTypeOf(nested.path[0].id).toEqualTypeOf<"guest" | "plan" | "review">();

// Conditions read the data as typed, and only name steps of the flow.
createStepper(steps, {
	when: {
		team: (data) => {
			expectTypeOf(data.account).toEqualTypeOf<{ email: string } | undefined>();
			return data.account?.email === "";
		},
	},
});
// @ts-expect-error unknown step id
createStepper(steps, { when: { payment: () => true } });

// A repeated id is a type error; ids that are not literals cannot be compared.
// @ts-expect-error duplicate step id
createStepper([{ id: "a" }, { id: "b" }, { id: "a" }]);
declare const dynamic: string;
createStepper([{ id: dynamic }, { id: dynamic }]);
createStepper([] as { id: string }[]);
// A generic wrapper compiles as it is, and checks its own callers with the same constraint.
export const loose = <const S extends readonly Step[]>(list: S) => createStepper(list);
const wrap = <const S extends readonly Step[] & UniqueStepIds<S>>(list: S) => createStepper(list);
expectTypeOf(wrap([{ id: "a" }, { id: "b" }]).current.id).toEqualTypeOf<"a" | "b">();
// @ts-expect-error duplicate step id
wrap([{ id: "a" }, { id: "a" }]);
