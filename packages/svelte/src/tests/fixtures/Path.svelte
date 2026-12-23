<script lang="ts">
import PathStep from "./PathStep.svelte";
import { type Api, signup } from "./signup";

let { ready, rendered }: { ready: (api: Api, login: (value: boolean) => void) => void; rendered: () => void } =
	$props();
const { Stepper } = signup;
let guest = $state(false);
</script>

<Stepper.Root aria-label="Sign up" when={{ login: () => guest, team: (data) => data.account?.type === "team" }}>
	{#snippet children()}
		<Stepper.List>
			{#snippet item(_step, index)}
				<Stepper.Item>
					<Stepper.Trigger>{index + 1} <Stepper.Title /></Stepper.Trigger>
				</Stepper.Item>
			{/snippet}
		</Stepper.List>
		<PathStep ready={(api) => ready(api, (value) => (guest = value))} {rendered} />
	{/snippet}
</Stepper.Root>
