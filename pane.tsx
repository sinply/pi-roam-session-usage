// The session usage pane, a side entry of a session view: the conversation the view is bound to, its generation
// speed, cache utilization and cost. All from the conversation's live view (its committed entries and its spend
// ledger, `AgentConversation`'s `view`), which the hold follows: the figures move as answers are committed.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, NotAvailable, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useMemo } from "react";
import { messages } from "./messages.ts";
import styles from "./pane.module.css";
import {
	hitRate,
	isEmpty,
	promptOf,
	type RequestUsage,
	type Snapshot,
	type Speed,
	snapshotOf,
	type Totals,
} from "./usage.ts";

/** What the pane reads of the conversation's remote: its view, followed live. */
const READ = ["view"] as const;

/** At most how many of the newest timed replies the speed chart draws. */
const CHART_MAX = 32;

/** A figure that is absent. */
const DASH = "–";

/** The pane for session `session` and the conversation the view is bound to; keyed by both, so nothing leaks. */
export function UsagePaneView({ session, conversation }: SidePartProps<undefined>) {
	return <UsagePane conversation={conversation} key={`${session}:${conversation}`} session={session} />;
}

/** One conversation's usage: its `AgentConversation` held for its live view. */
function UsagePane({ session, conversation }: { readonly session: SessionId; readonly conversation: ConversationKey }) {
	const { t } = useMessages(messages);
	const hold = useHeld(AgentConversation, { session, conversation }, READ);
	switch (hold.kind) {
		case "loading":
			return <p className={styles.notice}>{t("loading")}</p>;
		case "unavailable":
			return (
				<div className={styles.body} data-usage-unavailable="">
					<NotAvailable />
					<p className={styles.notice}>{hold.why ?? t("noAccess")}</p>
				</div>
			);
		case "failed":
			return (
				<div className={styles.body}>
					<ErrorLine text={hold.error} />
				</div>
			);
		case "ready":
			return <SnapshotBody view={hold.held.data.view} />;
	}
}

/** The pane's body for the conversation's view (null while it has not arrived). */
function SnapshotBody({ view }: { readonly view: unknown }) {
	const { t } = useMessages(messages);
	const snapshot = useMemo(() => snapshotOf(view), [view]);
	if (snapshot === undefined) return <p className={styles.notice}>{t("loading")}</p>;
	if (isEmpty(snapshot)) {
		return (
			<div className={styles.body}>
				<p className={styles.notice}>{t("empty")}</p>
			</div>
		);
	}
	return <Figures snapshot={snapshot} />;
}

/** The three summary cards and the three sections under them. */
function Figures({ snapshot }: { readonly snapshot: Snapshot }) {
	const { t } = useMessages(messages);
	const { totals, speed } = snapshot;
	const overallRate = hitRate(totals);
	const lastRate = speed.last === undefined ? undefined : hitRate(speed.last);
	return (
		<div className={styles.pane} data-usage-pane="">
			<div className={styles.body} data-selectable="">
				<div className={styles.cards}>
					<Card label={t("speed")} sub={t("speedAverage", speed.average)} value={t("speedValue", speed.recent)} />
					<Card label={t("cache")} sub={t("cacheRecent", lastRate)} value={t("percent", overallRate)} />
					<Card label={t("cost")} sub={t("costLast", speed.last?.cost)} value={t("money", totals.cost.total)} />
				</div>
				<SpeedSection speed={speed} totals={totals} />
				<CacheSection last={speed.last} totals={totals} />
				<CostSection last={speed.last} totals={totals} />
			</div>
		</div>
	);
}

/** One summary card: its label, its figure and a line of context. */
function Card({ label, value, sub }: { readonly label: string; readonly value: string; readonly sub: string }) {
	return (
		<div className={styles.card} data-usage-card="">
			<span className={styles.cardLabel}>{label}</span>
			<strong className={styles.cardValue}>{value}</strong>
			<span className={styles.cardSub}>{sub}</span>
		</div>
	);
}

/** The speed section: the chart of timed replies and its figures. */
function SpeedSection({ speed, totals }: { readonly speed: Speed; readonly totals: Totals }) {
	const { t } = useMessages(messages);
	const points = speed.points.slice(-CHART_MAX);
	const start = speed.points.length - points.length;
	const peak = points.reduce((max, point) => Math.max(max, point.speed), 0);
	return (
		<section className={styles.section} data-usage-section="speed">
			<header className={styles.head}>
				<h3 className={styles.heading}>{t("speedTitle")}</h3>
				<span className={styles.headline}>{t("speedOverall", speed.average)}</span>
			</header>
			{points.length === 0 ? (
				<p className={styles.note}>{t("noPoints")}</p>
			) : (
				<>
					<div aria-label={t("chart", points.length)} className={styles.chart} role="img">
						{points.map((point, index) => (
							<span
								className={styles.point}
								data-latest={index === points.length - 1 ? "" : undefined}
								key={`${point.entry}:${point.at}:${index}`}
								style={{ blockSize: `${peak > 0 ? Math.max((point.speed / peak) * 100, 2) : 0}%` }}
								title={t("bar", start + index + 1, point.model, point.speed, point.output, point.durationMs)}
							/>
						))}
					</div>
					<p className={styles.note}>{t("chart", points.length)}</p>
				</>
			)}
			<dl className={styles.rows}>
				<Row label={t("speedRecent")} value={t("speedValue", speed.recent)} />
				<Row label={t("speedPeak")} value={t("speedValue", speed.peak)} />
				<Row label={t("outputTokens")} value={t("tokens", totals.output)} />
				<Row label={t("totalTime")} value={t("duration", speed.durationMs)} />
				<Row foot label={t("repliesLabel")} value={t("replies", speed.responses)} />
			</dl>
		</section>
	);
}

/** The cache section: the whole conversation's prompt split by where it came from, and the newest request's share. */
function CacheSection({ totals, last }: { readonly totals: Totals; readonly last: RequestUsage | undefined }) {
	const { t } = useMessages(messages);
	const whole = promptOf(totals);
	const overall = hitRate(totals);
	const lastRate = last === undefined ? undefined : hitRate(last);
	const share = (value: number) => (whole > 0 ? t("share", value / whole) : DASH);
	const parts: readonly Part[] = [
		{ key: "read", label: t("cacheRead"), value: totals.cacheRead, shown: t("tokens", totals.cacheRead) },
		{ key: "written", label: t("cacheWritten"), value: totals.cacheWrite, shown: t("tokens", totals.cacheWrite) },
		{ key: "input", label: t("cacheMissed"), value: totals.input, shown: t("tokens", totals.input) },
	];
	return (
		<section className={styles.section} data-usage-section="cache">
			<header className={styles.head}>
				<h3 className={styles.heading}>{t("cacheTitle")}</h3>
				<span className={styles.headline}>{t("cacheOverall", overall)}</span>
			</header>
			<PartBar parts={parts} whole={whole} />
			<dl className={styles.rows}>
				{parts.map((part) => (
					<div data-part={part.key} key={part.key}>
						<dt>{part.label}</dt>
						<dd>
							{part.shown}
							<span className={styles.share}> {share(part.value)}</span>
						</dd>
					</div>
				))}
				<Row foot label={t("cacheLastRequest")} value={t("percent", lastRate)} />
			</dl>
			<p className={styles.note}>{t("cacheNote")}</p>
		</section>
	);
}

/** The cost section: the conversation's total by kind, and the newest answer's own cost. */
function CostSection({ totals, last }: { readonly totals: Totals; readonly last: RequestUsage | undefined }) {
	const { t } = useMessages(messages);
	const cost = totals.cost;
	const parts: readonly Part[] = [
		{ key: "input", label: t("costInput"), value: cost.input, shown: t("money", cost.input) },
		{ key: "output", label: t("costOutput"), value: cost.output, shown: t("money", cost.output) },
		{ key: "read", label: t("costCacheRead"), value: cost.cacheRead, shown: t("money", cost.cacheRead) },
		{ key: "written", label: t("costCacheWrite"), value: cost.cacheWrite, shown: t("money", cost.cacheWrite) },
	];
	return (
		<section className={styles.section} data-usage-section="cost">
			<header className={styles.head}>
				<h3 className={styles.heading}>{t("costTitle")}</h3>
				<span className={styles.headline}>{t("money", cost.total)}</span>
			</header>
			<PartBar parts={parts} whole={cost.total} />
			<dl className={styles.rows}>
				{parts.map((part) => (
					<div data-part={part.key} key={part.key}>
						<dt>{part.label}</dt>
						<dd>{part.shown}</dd>
					</div>
				))}
				<Row foot label={t("costTotal")} value={t("money", cost.total)} />
				<Row foot label={t("costLastAnswer")} value={last === undefined ? DASH : t("money", last.cost)} />
			</dl>
		</section>
	);
}

/** One part of a bar: its colour key, its name, its amount and that as shown. */
type Part = { readonly key: string; readonly label: string; readonly value: number; readonly shown: string };

/** The parts side by side in one rounded bar; the room left is the track. */
function PartBar({ parts, whole }: { readonly parts: readonly Part[]; readonly whole: number }) {
	return (
		<span aria-hidden className={styles.parts}>
			{whole > 0
				? parts.map((part) =>
						part.value > 0 ? (
							<span data-part={part.key} key={part.key} style={{ flexGrow: part.value / whole }} />
						) : null,
					)
				: null}
		</span>
	);
}

/** A row of a figure's list: its name and its amount; `foot` marks a row about the whole (no colour dot). */
function Row({ label, value, foot }: { readonly label: string; readonly value: string; readonly foot?: true }) {
	return (
		<div data-foot={foot === true ? "" : undefined}>
			<dt>{label}</dt>
			<dd>{value}</dd>
		</div>
	);
}
