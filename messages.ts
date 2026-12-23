// The plugin's texts people read: the pane's title and every label, figure and sentence (English and Simplified
// Chinese).

import { formatNumber } from "@earendil-works/pi-roam/v1";
import { sessionUsagePlugin } from "./plugin.ts";

// Module constants: `formatNumber` caches its formatters per language and options object.
/** One decimal place (speeds). */
const DECIMAL: Intl.NumberFormatOptions = { maximumFractionDigits: 1, minimumFractionDigits: 1 };
/** A share as a percentage, at most one decimal. */
const PERCENT: Intl.NumberFormatOptions = { style: "percent", maximumFractionDigits: 1 };
/** Typical amounts: whole cents. */
const CENTS: Intl.NumberFormatOptions = { style: "currency", currency: "USD" };
/** Amounts under a dollar: two significant digits ("$0.031"). */
const SMALL: Intl.NumberFormatOptions = { style: "currency", currency: "USD", maximumSignificantDigits: 2 };
/** Token counts: rounded, grouped. */
const COUNT: Intl.NumberFormatOptions = { maximumFractionDigits: 0 };
/** Seconds with one decimal. */
const SECONDS: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };

/** A cost in US dollars, as exact as it is worth reading: "$12.40", "$0.031", "$0.00". */
function money(amount: number): string {
	return formatNumber(amount, amount === 0 || amount >= 1 ? CENTS : SMALL);
}

/** A speed in tokens a second: "42.3 tok/s". */
function speed(value: number): string {
	return `${formatNumber(value, DECIMAL)} tok/s`;
}

/** A share as a percentage: "87%". */
function percent(share: number): string {
	return formatNumber(share, PERCENT);
}

/** Tokens, grouped: "12,345". */
function tokens(count: number): string {
	return formatNumber(count, COUNT);
}

/** A span of milliseconds: "840 ms", "4.2 s", "1 min 20 s". */
function duration(ms: number): string {
	if (ms < 1000) return `${formatNumber(Math.round(ms))} ms`;
	const seconds = ms / 1000;
	if (seconds < 60) return `${formatNumber(seconds, SECONDS)} s`;
	const whole = Math.round(seconds);
	return `${formatNumber(Math.floor(whole / 60))} min ${formatNumber(whole % 60)} s`;
}

/** The plugin's texts, by key. */
export const messages = sessionUsagePlugin.messages({
	en: {
		title: "Session usage",
		loading: "Loading…",
		noAccess: "This conversation's usage isn't available: reading it needs access to this session.",
		empty: "No model responses yet: there is no speed, cache utilization or cost to show.",
		/** The three figures at the top. */
		speed: "Speed",
		speedValue: (value: number | undefined) => (value === undefined ? "–" : speed(value)),
		speedAverage: (value: number | undefined) => (value === undefined ? "no average" : `avg ${speed(value)}`),
		cache: "Cache utilization",
		percent: (share: number | undefined) => (share === undefined ? "–" : percent(share)),
		cacheRecent: (share: number | undefined) => (share === undefined ? "last –" : `last ${percent(share)}`),
		cost: "Cost",
		costLast: (amount: number | undefined) => (amount === undefined ? "last –" : `last answer ${money(amount)}`),
		/** Output speed section. */
		speedTitle: "Output speed",
		speedOverall: (value: number | undefined) => (value === undefined ? "–" : speed(value)),
		chart: (count: number) => `Output speed of the last ${formatNumber(count)} timed replies`,
		bar: (index: number, model: string, value: number, output: number, ms: number) =>
			`#${formatNumber(index)} ${model} · ${speed(value)} · ${tokens(output)} tokens · ${duration(ms)}`,
		noPoints: "No reply has reported its duration yet.",
		speedRecent: "Last reply",
		speedPeak: "Peak",
		outputTokens: "Output tokens",
		totalTime: "Total time",
		repliesLabel: "Responses",
		replies: (count: number) => `${formatNumber(count)} ${count === 1 ? "reply" : "replies"}`,
		/** Cache section. */
		cacheTitle: "Cache utilization",
		cacheOverall: (share: number | undefined) => (share === undefined ? "overall –" : `overall ${percent(share)}`),
		cacheRead: "Read from cache",
		cacheWritten: "Written to cache",
		cacheMissed: "Uncached input",
		cacheLastRequest: "Last request",
		cacheNote: "Overall sums every request of this conversation; last is its newest reply.",
		/** Cost section. */
		costTitle: "Cost",
		costTotal: "Total",
		costInput: "Input",
		costOutput: "Output",
		costCacheRead: "Cache reads",
		costCacheWrite: "Cache writes",
		costLastAnswer: "Last answer",
		/** Formatters. */
		money,
		tokens,
		duration,
		share: (share: number) => percent(share),
	},
	"zh-Hans": {
		title: "会话用量",
		loading: "正在加载…",
		noAccess: "无法读取这段对话的用量：需要此会话的读取权限。",
		empty: "这段对话还没有模型回复，暂无速率、缓存利用率和费用可显示。",
		speed: "速率",
		speedValue: (value: number | undefined) => (value === undefined ? "–" : speed(value)),
		speedAverage: (value: number | undefined) => (value === undefined ? "暂无平均" : `平均 ${speed(value)}`),
		cache: "缓存利用率",
		percent: (share: number | undefined) => (share === undefined ? "–" : percent(share)),
		cacheRecent: (share: number | undefined) => (share === undefined ? "最近一次 –" : `最近一次 ${percent(share)}`),
		cost: "费用",
		costLast: (amount: number | undefined) => (amount === undefined ? "最近回复 –" : `最近回复 ${money(amount)}`),
		speedTitle: "输出速率",
		speedOverall: (value: number | undefined) => (value === undefined ? "–" : speed(value)),
		chart: (count: number) => `最近 ${formatNumber(count)} 次带用时的回复速率`,
		bar: (index: number, model: string, value: number, output: number, ms: number) =>
			`#${formatNumber(index)} ${model} · ${speed(value)} · ${tokens(output)} tokens · ${duration(ms)}`,
		noPoints: "还没有带用时的回复。",
		speedRecent: "最近一次",
		speedPeak: "峰值",
		outputTokens: "输出 tokens",
		totalTime: "总用时",
		repliesLabel: "回复",
		replies: (count: number) => `${formatNumber(count)} 次回复`,
		cacheTitle: "缓存利用率",
		cacheOverall: (share: number | undefined) => (share === undefined ? "整体 –" : `整体 ${percent(share)}`),
		cacheRead: "来自缓存",
		cacheWritten: "写入缓存",
		cacheMissed: "未缓存输入",
		cacheLastRequest: "最近一次请求",
		cacheNote: "整体为本对话全部请求的合计，最近一次为最新回复。",
		costTitle: "费用明细",
		costTotal: "合计",
		costInput: "输入",
		costOutput: "输出",
		costCacheRead: "缓存读取",
		costCacheWrite: "缓存写入",
		costLastAnswer: "最近一次回复",
		money,
		tokens,
		duration,
		share: (share: number) => percent(share),
	},
});
