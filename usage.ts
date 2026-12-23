// What one conversation's committed entries and spend ledger say about generation speed, cache utilization and cost:
// pure functions over the page's plain JSON. Nothing here trusts a field's shape, and nothing needs React.

import type { AssistantMessage } from "@earendil-works/pi-roam/v1/web";

/** pi-ai's usage: tokens by kind and their cost in dollars. */
export type Usage = AssistantMessage["usage"];

/** Cost in dollars, by the kind of token it paid for. */
export type CostTotals = {
	readonly input: number;
	readonly output: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
	readonly total: number;
};

/** Tokens and cost summed: every bucket of a conversation's ledger, or the responses the entries hold. */
export type Totals = {
	readonly input: number;
	readonly output: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
	readonly cost: CostTotals;
};

/** One model response that reported its duration: output tokens a second over that duration. */
export type ResponsePoint = {
	readonly entry: number;
	readonly at: number;
	readonly model: string;
	readonly output: number;
	readonly durationMs: number;
	readonly speed: number;
	readonly cost: number;
};

/** One request's usage: its prompt as the cache split it, its answer, and what it cost. */
export type RequestUsage = {
	readonly input: number;
	readonly output: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
	readonly cost: number;
};

/** What the loaded entries say about the conversation's speed. */
export type Speed = {
	/** Responses that reported a duration and output tokens, oldest first. */
	readonly points: readonly ResponsePoint[];
	/** The newest measured response's speed (tokens a second). */
	readonly recent: number | undefined;
	/** The measured responses' output tokens over their total duration (tokens a second). */
	readonly average: number | undefined;
	/** The fastest measured response. */
	readonly peak: number | undefined;
	/** How many assistant responses the entries hold. */
	readonly responses: number;
	/** Their total output tokens. */
	readonly output: number;
	/** The measured responses' total duration (ms). */
	readonly durationMs: number;
	/** The newest response that reported a prompt: its cache split and its cost. */
	readonly last: RequestUsage | undefined;
};

/** One conversation's figures, worked out from its live view. */
export type Snapshot = {
	readonly totals: Totals;
	readonly speed: Speed;
	/** Whether `totals` came from the conversation's spend ledger (else from the entries the view holds). */
	readonly ledger: boolean;
};

/** A spend ledger's buckets (`UsageState`): models' responses and tools' results, by key. */
const BUCKETS = ["models", "tools"] as const;

/** Whether `value` is a plain object (not null, not an array). */
function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `value` as a finite number, else 0. */
function numberOf(value: unknown): number {
	return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** `value` as a string, else the fallback. */
function textOf(value: unknown, fallback: string): string {
	return typeof value === "string" && value.length > 0 ? value : fallback;
}

/** Tokens and cost summed into. */
type Sum = { input: number; output: number; cacheRead: number; cacheWrite: number; cost: CostInProgress };
type CostInProgress = { input: number; output: number; cacheRead: number; cacheWrite: number; total: number };

/** The buckets of one usage, as far as its shape can be trusted. */
type UsageFields = { input: number; output: number; cacheRead: number; cacheWrite: number; cost: number };

/** A usage's tokens and its total cost, each missing field 0. */
function fieldsOf(value: unknown): UsageFields {
	if (!isRecord(value)) return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 };
	const cost = isRecord(value.cost) ? numberOf(value.cost.total) : 0;
	return {
		input: numberOf(value.input),
		output: numberOf(value.output),
		cacheRead: numberOf(value.cacheRead),
		cacheWrite: numberOf(value.cacheWrite),
		cost,
	};
}

/** `value`'s usage added into `sum`. */
function addUsage(sum: Sum, value: unknown): void {
	if (!isRecord(value)) return;
	sum.input += numberOf(value.input);
	sum.output += numberOf(value.output);
	sum.cacheRead += numberOf(value.cacheRead);
	sum.cacheWrite += numberOf(value.cacheWrite);
	const cost = isRecord(value.cost) ? value.cost : undefined;
	if (cost === undefined) return;
	sum.cost.input += numberOf(cost.input);
	sum.cost.output += numberOf(cost.output);
	sum.cost.cacheRead += numberOf(cost.cacheRead);
	sum.cost.cacheWrite += numberOf(cost.cacheWrite);
	sum.cost.total += numberOf(cost.total);
}

/** An empty sum. */
function zero(): Sum {
	return {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
	};
}

/** The totals of a spend ledger (`pi.usage`): every model's and tool's usage summed; `undefined` when it isn't a ledger. */
export function totalsOfLedger(ledger: unknown): Totals | undefined {
	if (!isRecord(ledger)) return undefined;
	const sum = zero();
	for (const key of BUCKETS) {
		const bucket = ledger[key];
		if (!isRecord(bucket)) continue;
		for (const usage of Object.values(bucket)) addUsage(sum, usage);
	}
	return sum;
}

/** The model messages an entry carries, as far as its shape can be read. */
function messagesOf(entry: unknown): readonly unknown[] | undefined {
	if (!isRecord(entry) || !Array.isArray(entry.model)) return undefined;
	return entry.model;
}

/** The totals of the responses the entries hold: each model answer's usage and each tool result's. */
export function totalsOfEntries(entries: readonly unknown[]): Totals {
	const sum = zero();
	for (const entry of entries) {
		const messages = messagesOf(entry);
		if (messages === undefined) continue;
		for (const message of messages) {
			if (!isRecord(message)) continue;
			if (message.role === "assistant" || message.role === "toolResult") addUsage(sum, message.usage);
		}
	}
	return sum;
}

/** A request's prompt: its tokens read from the cache, written to it, and not cached. */
export function promptOf(usage: {
	readonly input: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
}): number {
	return usage.input + usage.cacheRead + usage.cacheWrite;
}

/** The share of a prompt read from the cache (0 to 1); `undefined` for a prompt of no tokens. */
export function hitRate(usage: {
	readonly input: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
}): number | undefined {
	const prompt = promptOf(usage);
	return prompt === 0 ? undefined : usage.cacheRead / prompt;
}

/**
 * The conversation's speed from the entries the view holds: each assistant response that reported a duration and
 * output tokens is a point (tokens a second over that duration); the newest response that reported a prompt is `last`.
 */
export function speedOf(entries: readonly unknown[]): Speed {
	const points: ResponsePoint[] = [];
	let responses = 0;
	let output = 0;
	let durationMs = 0;
	let measured = 0;
	let recent: number | undefined;
	let peak: number | undefined;
	let last: RequestUsage | undefined;
	for (const entry of entries) {
		const messages = messagesOf(entry);
		if (messages === undefined) continue;
		const id = isRecord(entry) ? numberOf(entry.id) : 0;
		for (const message of messages) {
			if (!isRecord(message) || message.role !== "assistant") continue;
			const usage = fieldsOf(message.usage);
			responses++;
			output += usage.output;
			// A failed request reports no usable prompt: it is no "last request" to read the cache's share from.
			if (promptOf(usage) > 0 && message.stopReason !== "error") {
				last = {
					input: usage.input,
					output: usage.output,
					cacheRead: usage.cacheRead,
					cacheWrite: usage.cacheWrite,
					cost: usage.cost,
				};
			}
			const took = numberOf(message.durationMs);
			if (took > 0 && usage.output > 0) {
				const speed = usage.output / (took / 1000);
				points.push({
					entry: id,
					at: numberOf(message.timestamp),
					model: textOf(message.responseModel ?? message.model, ""),
					output: usage.output,
					durationMs: took,
					speed,
					cost: usage.cost,
				});
				measured += usage.output;
				durationMs += took;
				recent = speed;
				peak = peak === undefined ? speed : Math.max(peak, speed);
			}
		}
	}
	return {
		points,
		recent,
		average: durationMs > 0 ? measured / (durationMs / 1000) : undefined,
		peak,
		responses,
		output,
		durationMs,
		last,
	};
}

/** The conversation's figures from its live view (`ConversationView`), or `undefined` while the view is null or odd. */
export function snapshotOf(view: unknown): Snapshot | undefined {
	if (!isRecord(view)) return undefined;
	const entries = Array.isArray(view.entries) ? view.entries : [];
	const docs = isRecord(view.docs) ? view.docs : undefined;
	const totals = totalsOfLedger(docs?.["pi.usage"]);
	return { totals: totals ?? totalsOfEntries(entries), speed: speedOf(entries), ledger: totals !== undefined };
}

/** Whether the conversation has nothing to show yet: no response, no tokens, no cost. */
export function isEmpty(snapshot: Snapshot): boolean {
	const { totals, speed } = snapshot;
	return (
		speed.responses === 0 &&
		totals.input === 0 &&
		totals.output === 0 &&
		totals.cacheRead === 0 &&
		totals.cacheWrite === 0 &&
		totals.cost.total === 0
	);
}
