import { defineStepper, type } from "@stepperize/react";
import { ArrowRight, Check, User, Users } from "lucide-react";

type AccountType = "personal" | "team";

const onboarding = defineStepper([
	{ id: "account", title: "Account type", schema: type<AccountType>() },
	{ id: "profile", title: "Your profile" },
	{ id: "team", title: "Invite team" },
	{ id: "done", title: "All set" },
] as const);

const { Stepper, useStepperContext } = onboarding;

/**
 * Conditional steps: the account type chosen on the first step decides whether
 * the team step is part of the flow. `when` leaves it out as soon as the answer
 * changes, and the progress dots render `stepper.path`.
 */
export function ConditionalOnboardingBlock() {
	return (
		<Stepper.Root
			aria-label="Onboarding"
			linear
			// The step is part of the flow for as long as this holds.
			when={{ team: (data) => data.account !== "personal" }}
			className="w-full max-w-md rounded-xl border bg-background p-6 shadow-sm"
		>
			{() => <Inner />}
		</Stepper.Root>
	);
}

function Inner() {
	const stepper = useStepperContext();
	const { path, position } = stepper;
	const account = stepper.data.account ?? "team";

	return (
		<>
			{/* one dot per step of the path, so they shrink and grow with the answer */}
			<div className="flex items-center gap-1.5">
				{path.map((step, i) => (
					<span
						key={step.id}
						className={`h-1.5 flex-1 rounded-full transition-colors ${i <= position ? "bg-primary" : "bg-muted"}`}
					/>
				))}
			</div>
			<p className="mt-3 text-xs text-muted-foreground">
				Step {position + 1} of {path.length}
				{account === "personal" && " · team step skipped"}
			</p>

			<div className="mt-4 min-h-40">
				<Stepper.Content step="account" className="space-y-2">
					<p className="text-sm font-semibold">How will you use the app?</p>
					<Choice
						active={account === "personal"}
						icon={User}
						title="Just me"
						hint="A personal workspace"
						onClick={() => stepper.setData("account", "personal")}
					/>
					<Choice
						active={account === "team"}
						icon={Users}
						title="With my team"
						hint="Invite people to collaborate"
						onClick={() => stepper.setData("account", "team")}
					/>
				</Stepper.Content>

				<Stepper.Content forceMount step="profile" className="space-y-3">
					<p className="text-sm font-semibold">Tell us about you</p>
					<input
						placeholder="Display name"
						className="w-full rounded-lg border bg-muted/30 px-3 py-2 text-sm outline-none focus:border-primary"
					/>
					<input
						placeholder="Role"
						className="w-full rounded-lg border bg-muted/30 px-3 py-2 text-sm outline-none focus:border-primary"
					/>
				</Stepper.Content>

				<Stepper.Content forceMount step="team" className="space-y-3">
					<p className="text-sm font-semibold">Invite your team</p>
					<input
						placeholder="teammate@company.com"
						className="w-full rounded-lg border bg-muted/30 px-3 py-2 text-sm outline-none focus:border-primary"
					/>
					<p className="text-xs text-muted-foreground">
						Only shown because you picked a team account.
					</p>
				</Stepper.Content>

				<Stepper.Content
					step="done"
					className="grid place-items-center gap-2 py-6 text-center"
				>
					<span className="grid size-12 place-items-center rounded-full bg-chart-2/15 text-chart-2">
						<Check className="size-6" />
					</span>
					<p className="text-sm font-medium">You're all set</p>
					<p className="text-xs text-muted-foreground">
						{account === "team"
							? "Your team workspace is ready."
							: "Your personal workspace is ready."}
					</p>
				</Stepper.Content>
			</div>

			{stepper.current.id !== "done" && (
				<div className="mt-4 flex justify-between">
					<button
						type="button"
						onClick={() => stepper.prev()}
						disabled={stepper.isFirst}
						className="inline-flex h-9 items-center rounded-lg border bg-background px-4 text-sm font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
					>
						Back
					</button>
					<button
						type="button"
						onClick={() => stepper.next()}
						className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
					>
						{path[position + 1]?.id === "done" ? "Finish" : "Continue"}
						<ArrowRight className="size-4" />
					</button>
				</div>
			)}
		</>
	);
}

function Choice({
	active,
	icon: Icon,
	title,
	hint,
	onClick,
}: {
	active: boolean;
	icon: typeof User;
	title: string;
	hint: string;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
				active ? "border-primary bg-primary/5" : "hover:bg-muted"
			}`}
		>
			<span
				className={`grid size-9 place-items-center rounded-lg ${active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
			>
				<Icon className="size-4" />
			</span>
			<span className="flex-1">
				<span className="block text-sm font-medium">{title}</span>
				<span className="block text-xs text-muted-foreground">{hint}</span>
			</span>
			{active && <Check className="size-4 text-primary" />}
		</button>
	);
}
