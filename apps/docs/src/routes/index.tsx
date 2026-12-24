import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "@/components/landing/landing-page";
import {
	homeKeywords,
	homeMeta,
	jsonLdScript,
	seo,
	softwareApplicationLd,
	softwareSourceCodeLd,
	webSiteLd,
} from "@/lib/seo";

export const Route = createFileRoute("/")({
	component: Home,
	head: () => {
		const meta = homeMeta();
		const head = seo({
			fullTitle: meta.title,
			description: meta.description,
			socialTitle: meta.socialTitle,
			socialDescription: meta.socialDescription,
			socialSection: meta.socialSection,
			keywords: homeKeywords(),
			canonical: "/",
			type: "website",
		});
		return {
			...head,
			links: [
				...head.links,
				{ rel: "alternate", type: "text/markdown", href: "/index.md" },
			],
			scripts: [
				jsonLdScript(softwareApplicationLd()),
				jsonLdScript(softwareSourceCodeLd()),
				jsonLdScript(webSiteLd()),
			],
		};
	},
});

function Home() {
	return <LandingPage />;
}
