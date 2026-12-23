<script lang="ts">
import { untrack } from "svelte";
import { type Api, signup } from "./signup";

let { ready, rendered }: { ready: (api: Api) => void; rendered: () => void } = $props();
const api = signup.useStepperContext();
untrack(() => ready(api));
const account = signup.useStep("account");
$effect(() => {
	void account.data;
	untrack(rendered);
});
</script>

<form
	onsubmit={(event) => {
		event.preventDefault();
		account.next();
	}}
>
	<output>{account.data?.type ?? "none"}</output>
	<p>{account.errors.type}</p>
</form>
