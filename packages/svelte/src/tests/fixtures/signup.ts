import { defineStepper, type StandardSchemaV1 } from "../../lib/index";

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
export const signup = defineStepper([
	{ id: "login", title: "Login" },
	{ id: "account", title: "Account", schema },
	{ id: "team", title: "Team" },
	{ id: "payment", title: "Payment" },
]);
export type Api = ReturnType<typeof signup.useStepperContext>;
