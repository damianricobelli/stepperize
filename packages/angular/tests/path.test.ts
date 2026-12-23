import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { defineStepper, STEPPER_PRIMITIVES, type StandardSchemaV1 } from "@stepperize/angular";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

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
		.filter((trigger) => !trigger.closest('[style*="display: none"]'))
		.map((trigger) => trigger.textContent?.trim());

@Component({
	selector: "sz-account",
	template: `<output>{{ account().data?.type }}</output><p>{{ account().errors.type }}</p>`,
})
class AccountStep {
	readonly account = signup.injectStep("account");
}

@Component({
	selector: "sz-path",
	imports: [STEPPER_PRIMITIVES, AccountStep],
	template: `
		<div [stepperRoot]="stepper" aria-label="Sign up">
			<ol stepperList>
				@for (step of stepper.steps; track step.id) {
					<li [stepperItem]="step.id" #item="stepperItem">
						<button stepperTrigger>{{ item.value().position + 1 }} {{ step.title }}</button>
					</li>
				}
			</ol>
			<sz-account />
		</div>
	`,
})
class Path {
	readonly guest = signal(false);
	readonly stepper = signup.injectStepper({
		when: { login: () => this.guest(), team: (data) => data.account?.type === "team" },
	});
}

afterEach(() => TestBed.resetTestingModule());

async function mount() {
	const fixture = TestBed.createComponent(Path);
	document.body.appendChild(fixture.nativeElement);
	await fixture.whenStable();
	return { fixture, dom: fixture.nativeElement as HTMLElement, component: fixture.componentInstance };
}

it("hides the items the path skips, and follows the data and the signals its conditions read", async () => {
	const { fixture, dom, component } = await mount();
	expect(names(dom)).toEqual(["1 Account", "2 Payment"]);
	(dom.querySelector('[data-step="account"][role="tab"]') as HTMLElement).focus();
	await userEvent.keyboard("{ArrowRight}");
	expect((document.activeElement as HTMLElement).dataset.step).toBe("payment");
	component.stepper().setData("account", { type: "team" });
	await fixture.whenStable();
	expect(names(dom)).toEqual(["1 Account", "2 Team", "3 Payment"]);
	component.guest.set(true);
	// Read right after the change, as `linear` is.
	expect(component.stepper().path).toHaveLength(4);
	await fixture.whenStable();
	expect(names(dom)).toEqual(["1 Login", "2 Account", "3 Team", "4 Payment"]);
	const last = dom.querySelector('[data-step="payment"][role="tab"]');
	expect([last?.getAttribute("aria-posinset"), last?.getAttribute("aria-setsize")]).toEqual(["4", "4"]);
});

it("injectStep reads its own step, whose actions only move from it", async () => {
	const { fixture, dom, component } = await mount();
	const account = component.stepper().step("account");
	await account.next();
	await fixture.whenStable();
	expect(dom.querySelector("p")?.textContent).toBe("Pick one");
	await account.next({ type: "team" });
	await fixture.whenStable();
	expect(dom.querySelector("output")?.textContent).toBe("team");
	expect(component.stepper().current.id).toBe("team");
	await expect(account.next({ type: "personal" })).resolves.toMatchObject({ reason: "inactive" });
});
