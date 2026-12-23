import React from "react";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { defineStepper, type StandardSchemaV1 } from "../index";
import { act } from "./act";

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
let renders = 0;

function AccountStep() {
	const account = signup.useStep("account");
	renders++;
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

function Signup({ guest = false }: { guest?: boolean }) {
	return (
		<signup.Stepper.Root
			aria-label="Sign up"
			when={{ login: () => guest, team: (data) => data.account?.type === "team" }}
		>
			{(stepper) => {
				api = stepper;
				return (
					<>
						<signup.Stepper.List>
							{(_step, index) => (
								<signup.Stepper.Item>
									<signup.Stepper.Trigger>
										{index + 1} <signup.Stepper.Title />
									</signup.Stepper.Trigger>
								</signup.Stepper.Item>
							)}
						</signup.Stepper.List>
						<AccountStep />
					</>
				);
			}}
		</signup.Stepper.Root>
	);
}

it("the list shows the path, numbered, and follows the data and the props its conditions read", async () => {
	const { container, rerender } = await render(<Signup />);
	expect(names(container)).toEqual(["1 Account", "2 Payment"]);
	await act(() => api.setData("account", { type: "team" }));
	expect(names(container)).toEqual(["1 Account", "2 Team", "3 Payment"]);
	const last = container.querySelector('[data-step="payment"][role="tab"]');
	expect([last?.getAttribute("aria-posinset"), last?.getAttribute("aria-setsize")]).toEqual(["3", "3"]);
	await rerender(<Signup guest />);
	expect(names(container)).toEqual(["1 Login", "2 Account", "3 Team", "4 Payment"]);
});

it("an Item you write for a step the path skips is hidden", async () => {
	const { container } = await render(
		<signup.Stepper.Root when={{ login: () => false }} aria-label="Sign up">
			<signup.Stepper.Item step="login" />
			<signup.Stepper.Item step="account" />
		</signup.Stepper.Root>,
	);
	expect(Array.from(container.querySelectorAll("li"), (item) => item.hidden)).toEqual([true, false]);
});

it("useStep reads and moves its own step, and only renders for it", async () => {
	renders = 0;
	const { container } = await render(
		<signup.Provider when={{ login: () => false }}>
			<AccountStep />
			<Grab />
		</signup.Provider>,
	);
	await act(() => container.querySelector("form")?.requestSubmit());
	expect(container.querySelector("p")?.textContent).toBe("Pick one");
	const before = renders;
	await act(() => api.setData("payment", 1));
	expect(renders).toBe(before);
	await act(() => api.setData("account", { type: "team" }));
	expect(container.querySelector("output")?.textContent).toBe("team");
	expect(container.querySelector("p")?.textContent).toBe("");
	await act(() => container.querySelector("form")?.requestSubmit());
	expect(api.current.id).toBe("team");
	await expect(api.step("account").next({ type: "personal" })).resolves.toMatchObject({ reason: "inactive" });
});

function Grab() {
	const stepper = signup.useStepperContext();
	React.useLayoutEffect(() => {
		api = stepper;
	});
	return null;
}

it("items you write for steps the path skips are hidden, and the arrow keys pass over them", async () => {
	const { container } = await render(
		<React.StrictMode>
			<signup.Stepper.Root when={{ login: () => false, team: () => false }} aria-label="Sign up">
				<signup.Stepper.List>
					{signup.steps.map((step) => (
						<signup.Stepper.Item key={step.id} step={step.id}>
							<signup.Stepper.Trigger>{step.title}</signup.Stepper.Trigger>
						</signup.Stepper.Item>
					))}
				</signup.Stepper.List>
			</signup.Stepper.Root>
		</React.StrictMode>,
	);
	const tab = (id: string) => container.querySelector<HTMLElement>(`[data-step="${id}"][role="tab"]`);
	expect(names(container)).toEqual(["Account", "Payment"]);
	expect(tab("payment")?.getAttribute("aria-posinset")).toBe("2");
	tab("account")?.focus();
	await userEvent.keyboard("{ArrowRight}");
	expect(document.activeElement).toBe(tab("payment"));
	await userEvent.keyboard("{ArrowLeft}");
	expect(document.activeElement).toBe(tab("account"));
});
