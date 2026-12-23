import { html, LitElement } from "lit";
import { afterEach, expect, it } from "vitest";
import { defineStepper, type StandardSchemaV1 } from "../index";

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

class PathElement extends LitElement {
	static properties = { guest: { type: Boolean } };
	declare guest: boolean;
	stepper = signup.controller(this, () => ({
		when: { login: () => this.guest, team: (data) => data.account?.type === "team" },
	}));

	render() {
		const s = this.stepper;
		const account = s.value.step("account");
		return html`
			<div ${s.root()} aria-label="Sign up">
				<ol ${s.list()}>
					${s.steps.map(
						(step) => html`
							<li ${s.item(step.id)}>
								<button ${s.trigger(step.id)}>${s.at(step.id).position + 1} ${step.title}</button>
							</li>
						`,
					)}
				</ol>
				<output>${account.data?.type}</output>
				<p>${account.errors.type}</p>
			</div>
		`;
	}
}
customElements.define("sz-path", PathElement);

afterEach(() => document.querySelector("sz-path")?.remove());

async function mount() {
	const element = document.body.appendChild(document.createElement("sz-path") as PathElement);
	const settled = async () => {
		await new Promise((resolve) => setTimeout(resolve));
		await element.updateComplete;
	};
	await settled();
	return { element, dom: element.shadowRoot as ShadowRoot, settled };
}

it("hides the items the path skips, and follows the data and the properties its conditions read", async () => {
	const { element, dom, settled } = await mount();
	expect(names(dom)).toEqual(["1 Account", "2 Payment"]);
	element.stepper.flow.setData("account", { type: "team" });
	await settled();
	expect(names(dom)).toEqual(["1 Account", "2 Team", "3 Payment"]);
	element.guest = true;
	await settled();
	expect(names(dom)).toEqual(["1 Login", "2 Account", "3 Team", "4 Payment"]);
	const last = dom.querySelector('[data-step="payment"][role="tab"]');
	expect([last?.getAttribute("aria-posinset"), last?.getAttribute("aria-setsize")]).toEqual(["4", "4"]);
});

it("a step's handle shows its errors and moves only from it", async () => {
	const { element, dom, settled } = await mount();
	const account = element.stepper.value.step("account");
	await account.next();
	await settled();
	expect(dom.querySelector("p")?.textContent).toBe("Pick one");
	await account.next({ type: "team" });
	await settled();
	expect(dom.querySelector("output")?.textContent).toBe("team");
	expect(element.stepper.value.current.id).toBe("team");
	await expect(account.next({ type: "personal" })).resolves.toMatchObject({ reason: "inactive" });
});
