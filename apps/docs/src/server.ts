import handler from "@tanstack/react-start/server-entry";
import { FastResponse } from "srvx";
import { negotiateMarkdown } from "@/lib/markdown-negotiation";

globalThis.Response = FastResponse;

export default {
	async fetch(req: Request): Promise<Response> {
		return await negotiateMarkdown(req, (request) => handler.fetch(request));
	},
};
