import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-vue";
import { defineComponent, nextTick, ref } from "vue";
import { defineStepper, type StandardSchemaV1 } from "../index";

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

const AccountStep = defineComponent(() => {
	const account = signup.useStep("account");
	return () => {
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
	};
});
const Grab = defineComponent(() => {
	api = signup.useStepperContext();
	return () => null;
});

it("the list shows the path, numbered, and follows the data and the refs its conditions read", async () => {
	const guest = ref(false);
	const when = {
		login: () => guest.value,
		team: (data: { account?: Account }) => data.account?.type === "team",
	};
	const { container } = await render(
		defineComponent(() => () => (
			<signup.Stepper.Root aria-label="Sign up" when={when}>
				<signup.Stepper.List
					v-slots={{
						item: ({ index }) => (
							<signup.Stepper.Item>
								<signup.Stepper.Trigger>
									{index + 1} <signup.Stepper.Title />
								</signup.Stepper.Trigger>
							</signup.Stepper.Item>
						),
					}}
				/>
				<Grab />
			</signup.Stepper.Root>
		)),
	);
	expect(names(container)).toEqual(["1 Account", "2 Payment"]);
	api.setData("account", { type: "team" });
	await nextTick();
	expect(names(container)).toEqual(["1 Account", "2 Team", "3 Payment"]);
	guest.value = true;
	await nextTick();
	expect(names(container)).toEqual(["1 Login", "2 Account", "3 Team", "4 Payment"]);
	const last = container.querySelector('[data-step="payment"][role="tab"]');
	expect([last?.getAttribute("aria-posinset"), last?.getAttribute("aria-setsize")]).toEqual(["4", "4"]);
});

it("useStep reads and moves its own step, and only renders for it", async () => {
	renders = 0;
	const when = { login: () => false };
	const { container } = await render(
		defineComponent(() => () => (
			<signup.Provider when={when}>
				<AccountStep />
				<Grab />
			</signup.Provider>
		)),
	);
	const submit = async () => {
		container.querySelector("form")?.requestSubmit();
		await nextTick();
	};
	await submit();
	expect(container.querySelector("p")?.textContent).toBe("Pick one");
	const before = renders;
	api.setData("payment", 1);
	await nextTick();
	expect(renders).toBe(before);
	api.setData("account", { type: "team" });
	await nextTick();
	expect(container.querySelector("output")?.textContent).toBe("team");
	await submit();
	expect(api.current.id).toBe("team");
	await expect(api.step("account").next({ type: "personal" })).resolves.toMatchObject({ reason: "inactive" });
});

it("items you write for steps the path skips are hidden, and the arrow keys pass over them", async () => {
	const { container } = await render(
		defineComponent(() => () => (
			<signup.Stepper.Root when={{ login: () => false, team: () => false }} aria-label="Sign up">
				<signup.Stepper.List>
					{{
						default: () =>
							signup.steps.map((step) => (
								<signup.Stepper.Item key={step.id} step={step.id}>
									<signup.Stepper.Trigger>{step.title}</signup.Stepper.Trigger>
								</signup.Stepper.Item>
							)),
					}}
				</signup.Stepper.List>
			</signup.Stepper.Root>
		)),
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
