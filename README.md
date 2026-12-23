# Session Usage

A Pi Roam plugin: a session side pane showing the bound conversation's generation speed, cache utilization and cost,
live from the conversation's view (its committed entries and its spend ledger `pi.usage`).

- **Speed**: the newest reply's output speed in tokens a second, its average and peak, and a chart of the recent
  timed replies (hover a bar for its model, output tokens and duration).
- **Cache utilization**: the share of the prompt read from the cache, overall and for the last request, with the
  cache / written / uncached split and their shares.
- **Cost**: the conversation's total in dollars by kind (input, output, cache reads, cache writes) and the last
  answer's cost.

Texts in English and Simplified Chinese.

## Install

From a terminal on the Pi Roam machine:

```sh
pi-roam plugin install git:github.com/sinply/pi-roam-session-usage
```

Or in the UI: **Plugins > Add plugin**, paste `git:github.com/sinply/pi-roam-session-usage`, **Look up**, then
**Install**.

## Where it shows

In a session's area, open the "+" menu and pick **Session usage** (会话用量). It follows the conversation the view is
bound to: the main one, or a subagent's.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```
