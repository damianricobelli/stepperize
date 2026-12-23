<script lang="ts">
import { signup } from "./signup";

const { Stepper, steps } = signup;
</script>

<Stepper.Root aria-label="Sign up" when={{ login: () => false, team: () => false }}>
	<Stepper.List>
		{#each steps as step (step.id)}
			<Stepper.Item step={step.id}>
				<Stepper.Trigger>{step.title}</Stepper.Trigger>
			</Stepper.Item>
		{/each}
	</Stepper.List>
</Stepper.Root>
