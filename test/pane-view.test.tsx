// The usage pane on page stand-ins (`/v1/testing/page`): it holds the conversation's `AgentConversation` view,
// draws the speed, cache and cost figures from it, and moves as the view commits another answer. Run with
// `node --import @earendil-works/pi-roam/v1/testing/page --test ./test/pane-view.test.tsx`.

import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import {
	type AdmitSelf,
	allow,
	BACKGROUND_CONTEXT as context,
	type JsonValue,
	type PiRoamPrincipal,
	type Self,
} from "@earendil-works/pi-roam/v1";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, type StandIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import type { ViewRoute } from "@earendil-works/pi-roam/v1/web";
import { waitFor } from "@testing-library/dom";
import { UsagePaneView } from "../pane.tsx";

const session = ids.session("s1");
const conversation = ids.conversation("1");

/** A usage object as pi-ai writes it. */
function usage(
	input: number,
	output: number,
	cacheRead: number,
	cacheWrite: number,
	cost: { input?: number; output?: number; cacheRead?: number; cacheWrite?: number; total: number },
) {
	return {
		input,
		output,
		cacheRead,
		cacheWrite,
		totalTokens: input + output + cacheRead + cacheWrite,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, ...cost },
	};
}

/** An assistant message in an entry. */
function answer(u: ReturnType<typeof usage>, at: number, took: number, model: string) {
	return {
		role: "assistant",
		content: [],
		api: "anthropic-messages",
		provider: "anthropic",
		model,
		usage: u,
		stopReason: "stop",
		timestamp: at,
		durationMs: took,
	};
}

/** A conversation view with two timed answers: 50 tok/s and 60 tok/s, 80% of the prompt cached. */
function view(extra = false): JsonValue {
	const first = usage(1_000, 200, 8_000, 1_000, {
		input: 0.01,
		output: 0.02,
		cacheRead: 0.003,
		cacheWrite: 0.004,
		total: 0.037,
	});
	const second = usage(500, 300, 9_000, 0, { input: 0.005, output: 0.025, cacheRead: 0.002, total: 0.032 });
	const ledger = {
		models: {
			"claude-test": first,
			...(extra ? { "claude-next": second } : {}),
		},
		tools: {},
	};
	return {
		conversation: { id: "1" },
		entries: [
			{ id: 1, kind: "pi.input", model: [answer(first, 2_000, 4_000, "claude-test")] },
			...(extra ? [{ id: 2, kind: "pi.input", model: [answer(second, 10_000, 5_000, "claude-next")] }] : []),
		],
		docs: { "pi.usage": ledger },
	};
}

let page: PageStandIns;
let live: ReturnType<typeof standInValue<JsonValue>>;

beforeEach(async () => {
	live = standInValue<JsonValue>(view());
	// The conversation's remote on the session's stand-in worker: the live view and nothing else the pane reads.
	const serveConversation: StandIn = {
		session,
		serve: (host) => {
			host.serve(
				AgentConversation,
				(_params: unknown, _principal: PiRoamPrincipal, _admitted: unknown, self: Self<PiRoamPrincipal>) =>
					({
						view: () => live.watch(self),
						returned: () => self.derive([], () => []),
						entries: async () => ({ items: [], more: false }),
						image: async () => new Uint8Array(),
						submit: async () => null,
						withdraw: async () => "gone",
						take: async () => false,
						abort: async () => null,
						compact: async () => null,
						cancelCompaction: async () => null,
					}) as never,
				{
					admit: (_params: unknown, _principal: PiRoamPrincipal, self: AdmitSelf) =>
						self.derive([], () => allow({ granted: ["read", "send", "stop", "configure"] })),
				},
			);
		},
	};
	page = await pageStandIns({ serve: [serveConversation], address: "/" }, context);
	page.render(<UsagePaneView conversation={conversation} route={{} as ViewRoute<undefined>} session={session} />);
});
afterEach(() => page.close(context));

/** The pane's text, empty until the hold is ready. */
function paneText(): string {
	return document.querySelector("[data-usage-pane]")?.textContent ?? "";
}

it("draws the speed, cache and cost figures of the conversation's view", async () => {
	await waitFor(() => assert.match(paneText(), /50\.0 tok\/s/));
	const text = paneText();
	assert.match(text, /avg 50\.0 tok\/s/);
	assert.match(text, /Cache utilization80%/);
	assert.match(text, /last 80%/);
	assert.match(text, /\$0\.037/);
	assert.match(text, /Read from cache8,000 80%/);
	assert.match(text, /Last request80%/);
	// The chart draws one point per timed reply.
	assert.equal(document.querySelectorAll("[data-usage-section='speed'] [title]").length, 1);
	assert.deepEqual(page.errors, []);
});

it("moves as the view commits another answer", async () => {
	await waitFor(() => assert.match(paneText(), /50\.0 tok\/s/));
	live.set(view(true));
	await waitFor(() => assert.match(paneText(), /60\.0 tok\/s/));
	const text = paneText();
	assert.match(text, /avg 55\.6 tok\/s/);
	// 17,000 cached of 19,500 prompt tokens: 87.2%.
	assert.match(text, /87\.2%/);
	assert.match(text, /\$0\.069/);
	await waitFor(() => assert.equal(document.querySelectorAll("[data-usage-section='speed'] [title]").length, 2));
	assert.deepEqual(page.errors, []);
});
