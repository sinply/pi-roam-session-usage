// The figures the usage pane works out from a conversation's view: speed from the timed responses, cache from the
// prompt's split, cost from the spend ledger, and the fallbacks when the ledger or a field is missing.

import assert from "node:assert/strict";
import { it } from "node:test";
import { hitRate, isEmpty, promptOf, snapshotOf, speedOf, totalsOfEntries, totalsOfLedger } from "../usage.ts";

/** A usage object as pi-ai writes it: tokens by kind and their cost in dollars. */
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

/** An assistant message in an entry: `at` its timestamp, `took` its duration (none: legacy). */
function answer(u: ReturnType<typeof usage>, at: number, took?: number, model = "claude-test", stopReason = "stop") {
	return {
		role: "assistant",
		content: [],
		api: "anthropic-messages",
		provider: "anthropic",
		model,
		usage: u,
		stopReason,
		timestamp: at,
		...(took === undefined ? {} : { durationMs: took }),
	};
}

it("measures each timed reply and averages over their output and time", () => {
	const entries = [
		{
			id: 1,
			model: [
				{ role: "user", content: "hi", timestamp: 1_000 },
				answer(usage(1_000, 200, 8_000, 1_000, { total: 0.02 }), 2_000, 4_000),
			],
		},
		{
			id: 2,
			model: [
				answer(usage(500, 300, 9_000, 0, { total: 0.03 }), 10_000, 5_000, "claude-next"),
				// A legacy answer with no duration: counted as a response, never a point.
				answer(usage(400, 100, 9_000, 0, { total: 0.01 }), 20_000),
				// An error with no output: not a point either.
				answer(usage(400, 0, 0, 0, { total: 0 }), 30_000, 1_000, "claude-test", "error"),
			],
		},
	];
	const speed = speedOf(entries);
	assert.equal(speed.responses, 4);
	assert.equal(speed.points.length, 2);
	assert.deepEqual(
		speed.points.map((point) => ({
			entry: point.entry,
			model: point.model,
			speed: point.speed,
			output: point.output,
		})),
		[
			{ entry: 1, model: "claude-test", speed: 50, output: 200 },
			{ entry: 2, model: "claude-next", speed: 60, output: 300 },
		],
	);
	assert.equal(speed.recent, 60);
	assert.equal(speed.peak, 60);
	assert.equal(speed.average, 500 / 9);
	assert.equal(speed.output, 600);
	assert.equal(speed.durationMs, 9_000);
	// The newest response that reported a prompt: the legacy answer at 20_000 (its prompt is 9,400 tokens).
	assert.deepEqual(speed.last, { input: 400, output: 100, cacheRead: 9_000, cacheWrite: 0, cost: 0.01 });
});

it("has no speed without a timed reply, and no last request without a prompt", () => {
	const speed = speedOf([{ id: 1, model: [answer(usage(0, 0, 0, 0, { total: 0 }), 1_000)] }, "junk", { id: 2 }]);
	assert.equal(speed.responses, 1);
	assert.equal(speed.points.length, 0);
	assert.equal(speed.recent, undefined);
	assert.equal(speed.average, undefined);
	assert.equal(speed.peak, undefined);
	assert.equal(speed.last, undefined);
});

it("splits a prompt into the cache's share and the rest", () => {
	const u = { input: 1_000, cacheRead: 8_000, cacheWrite: 1_000 };
	assert.equal(promptOf(u), 10_000);
	assert.equal(hitRate(u), 0.8);
	assert.equal(hitRate({ input: 0, cacheRead: 0, cacheWrite: 0 }), undefined);
});

it("sums a spend ledger's model and tool buckets, and its junk fields as zero", () => {
	const ledger = {
		models: {
			"anthropic/claude": usage(1_000, 200, 8_000, 1_000, {
				input: 0.01,
				output: 0.02,
				cacheRead: 0.003,
				cacheWrite: 0.004,
				total: 0.037,
			}),
		},
		tools: {
			web: { ...usage(0, 0, 0, 0, { total: 0 }), cost: { total: 0.005 } },
			odd: "not a usage",
		},
	};
	const totals = totalsOfLedger(ledger);
	assert.ok(totals !== undefined);
	assert.equal(totals.input, 1_000);
	assert.equal(totals.output, 200);
	assert.equal(totals.cacheRead, 8_000);
	assert.equal(totals.cacheWrite, 1_000);
	assert.equal(totals.cost.input, 0.01);
	assert.equal(totals.cost.output, 0.02);
	assert.equal(totals.cost.cacheRead, 0.003);
	assert.equal(totals.cost.cacheWrite, 0.004);
	assert.ok(Math.abs(totals.cost.total - 0.042) < 1e-12);
	assert.equal(totalsOfLedger(undefined), undefined);
	assert.equal(totalsOfLedger("nope"), undefined);
	const empty = totalsOfLedger({});
	assert.ok(empty !== undefined);
	assert.equal(empty.cost.total, 0);
});

it("falls back on the entries' responses when there is no ledger", () => {
	const entries = [
		{
			id: 1,
			model: [
				answer(usage(100, 50, 900, 0, { input: 0.001, output: 0.002, total: 0.003 }), 1_000, 1_000),
				{ role: "toolResult", usage: usage(0, 0, 0, 0, { total: 0.001 }), timestamp: 2_000 },
			],
		},
	];
	const totals = totalsOfEntries(entries);
	assert.equal(totals.input, 100);
	assert.equal(totals.output, 50);
	assert.equal(totals.cacheRead, 900);
	assert.equal(totals.cost.total, 0.004);
});

it("reads a view's totals from its ledger when there is one, else from its entries", () => {
	assert.equal(snapshotOf(null), undefined);
	assert.equal(snapshotOf(undefined), undefined);
	const entries = [{ id: 1, model: [answer(usage(100, 50, 900, 0, { total: 0.003 }), 1_000, 1_000)] }];
	const withLedger = snapshotOf({
		entries,
		docs: { "pi.usage": { models: { m: usage(100, 50, 900, 0, { total: 0.5 }) } } },
	});
	assert.ok(withLedger !== undefined);
	assert.equal(withLedger.ledger, true);
	assert.equal(withLedger.totals.cost.total, 0.5);
	assert.equal(withLedger.speed.recent, 50);
	const withoutLedger = snapshotOf({ entries, docs: {} });
	assert.ok(withoutLedger !== undefined);
	assert.equal(withoutLedger.ledger, false);
	assert.equal(withoutLedger.totals.cost.total, 0.003);
	// No entries and no ledger: empty.
	const empty = snapshotOf({ entries: [], docs: {} });
	assert.ok(empty !== undefined);
	assert.equal(isEmpty(empty), true);
	assert.equal(isEmpty(withLedger), false);
});
