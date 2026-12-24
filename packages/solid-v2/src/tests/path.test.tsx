import { createEffect, createSignal } from "solid-js";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { defineStepper, type StandardSchemaV1 } from "../index";
import { cleanup, render, settle } from "./render";

afterEach(cleanup);

type Account = { type: "personal" | "team" };
const schema: StandardSchemaV1<Account, Account> = {
	"~standard": {
		version: 1,
		vendor: "test",
		validate: (value) =>
			(value as Account | undefined)?.type
				? { value: value as Account }
				: { issues: [{ message: "Pick one", path: ["type"] }] },
	},
};
const signup = defineStepper([
	{ id: "login", title: "Login" },
	{ id: "account", title: "Account", schema },
	{ id: "team", title: "Team" },
	{ id: "payment", title: "Payment" },
]);
const names = (node: ParentNode) =>
	Array.from(node.querySelectorAll<HTMLElement>('[data-component="stepper-trigger"]'))
		.filter((trigger) => !trigger.closest("[hidden]"))
		.map((trigger) => trigger.textContent?.trim());
type Api = ReturnType<typeof signup.useStepper>;
let api: Api;

function Grab() {
	api = signup.useStepperContext();
	return null;
}
function AccountStep(props: { onRun?: () => void }) {
	const account = signup.useStep("account");
	createEffect(
		() => account.data,
		() => {
			props.onRun?.();
		},
	);
	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				account.next();
			}}
		>
			<output>{account.data?.type ?? "none"}</output>
			<p>{account.errors.type}</p>
		</form>
	);
}

it("the list shows the path, numbered, and follows the data and the signals its conditions read", async () => {
	const [guest, setGuest] = createSignal(false);
	const { container } = render(() => (
		<signup.Stepper.Root
			aria-label="Sign up"
			when={{ login: () => guest(), team: (data) => data.account?.type === "team" }}
		>
			<signup.Stepper.List>
				{(_step) => (
					<signup.Stepper.Item>
						{(item) => (
							<signup.Stepper.Trigger>
								{item.position + 1} <signup.Stepper.Title />
							</signup.Stepper.Trigger>
						)}
					</signup.Stepper.Item>
				)}
			</signup.Stepper.List>
			<Grab />
		</signup.Stepper.Root>
	));
	expect(names(container)).toEqual(["1 Account", "2 Payment"]);
	const payment = container.querySelector('[data-step="payment"][role="tab"]');
	api.setData("account", { type: "team" });
	await settle();
	expect(names(container)).toEqual(["1 Account", "2 Team", "3 Payment"]);
	setGuest(true);
	await settle();
	expect(names(container)).toEqual(["1 Login", "2 Account", "3 Team", "4 Payment"]);
	// The items that stay are the same elements.
	expect(container.querySelector('[data-step="payment"][role="tab"]')).toBe(payment);
	expect([payment?.getAttribute("aria-posinset"), payment?.getAttribute("aria-setsize")]).toEqual(["4", "4"]);
});

it("useStep reads and moves its own step, and only runs for it", async () => {
	let runs = 0;
	const { container } = render(() => (
		<signup.Provider when={{ login: () => false }}>
			<AccountStep onRun={() => runs++} />
			<Grab />
		</signup.Provider>
	));
	container.querySelector("form")?.requestSubmit();
	await settle();
	expect(container.querySelector("p")?.textContent).toBe("Pick one");
	const before = runs;
	api.setData("payment", 1);
	await settle();
	expect(runs).toBe(before);
	api.setData("account", { type: "team" });
	await settle();
	expect(container.querySelector("output")?.textContent).toBe("team");
	container.querySelector("form")?.requestSubmit();
	await settle();
	expect(api.current.id).toBe("team");
	await expect(api.step("account").next({ type: "personal" })).resolves.toMatchObject({ reason: "inactive" });
});

it("items you write for steps the path skips are hidden, and the arrow keys pass over them", async () => {
	const { container } = render(() => (
		<signup.Stepper.Root when={{ login: () => false, team: () => false }} aria-label="Sign up">
			<signup.Stepper.List>
				{signup.steps.map((step) => (
					<signup.Stepper.Item step={step.id}>
						<signup.Stepper.Trigger>{step.title}</signup.Stepper.Trigger>
					</signup.Stepper.Item>
				))}
			</signup.Stepper.List>
		</signup.Stepper.Root>
	));
	const tab = (id: string) => container.querySelector<HTMLElement>(`[data-step="${id}"][role="tab"]`);
	expect(names(container)).toEqual(["Account", "Payment"]);
	expect(tab("payment")?.getAttribute("aria-posinset")).toBe("2");
	tab("account")?.focus();
	await userEvent.keyboard("{ArrowRight}");
	expect(document.activeElement).toBe(tab("payment"));
	await userEvent.keyboard("{ArrowLeft}");
	expect(document.activeElement).toBe(tab("account"));
});
