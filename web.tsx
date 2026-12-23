// The plugin's web facet: the Session usage pane, offered in each session area's "+" menu, and its texts.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { MonitoringIcon, plugin } from "@earendil-works/pi-roam/v1/web";
import { SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "./messages.ts";
import { UsagePaneView } from "./pane.tsx";

/** The plugin's names on the page. */
const usageWeb = plugin("sinplyx.session-usage");

/** The pane's token: a side entry of `SessionParts` with no piece of the address of its own. */
const UsagePane = usageWeb.sidePart<undefined>("usage");

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({
			token: UsagePane,
			title: messages.message("title"),
			icon: MonitoringIcon,
			component: UsagePaneView,
		}),
	]);
	self.contribute(Translations, messages.translations);
});
