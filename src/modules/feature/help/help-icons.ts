import type { HelpUnitType } from "@data-help";
import {
	mdiAccountKeyOutline,
	mdiCalendarSync,
	mdiClipboardCheckOutline,
	mdiDoorOpen,
	mdiFlagOutline,
	mdiFolderMultipleImage,
	mdiFormatListNumbered,
	mdiHelpCircleOutline,
	mdiLifebuoy,
	mdiLightbulbOnOutline,
	mdiLogin,
	mdiNewspaperVariantOutline,
	mdiRocketLaunchOutline,
	mdiSchoolOutline,
	mdiShieldCheckOutline,
	mdiSwapHorizontal,
	mdiTableLarge,
	mdiVideoOutline,
	mdiViewDashboardEditOutline,
	mdiWrenchOutline,
} from "@icons/material";

/**
 * Icons from the content (topics.yml, guides/*.yml) by name. Deliberately a fixed list instead of all @mdi/js icons,
 * to keep the bundle small. A new icon in the content → add it here (otherwise the question mark appears).
 */
const ICONS: Record<string, string> = {
	mdiAccountKeyOutline,
	mdiCalendarSync,
	mdiClipboardCheckOutline,
	mdiDoorOpen,
	mdiFolderMultipleImage,
	mdiLifebuoy,
	mdiLogin,
	mdiNewspaperVariantOutline,
	mdiRocketLaunchOutline,
	mdiSchoolOutline,
	mdiShieldCheckOutline,
	mdiSwapHorizontal,
	mdiVideoOutline,
	mdiViewDashboardEditOutline,
	mdiWrenchOutline,
};

export const helpIcon = (name: string | undefined): string => (name && ICONS[name]) || mdiHelpCircleOutline;

export const TYPE_ICONS: Record<HelpUnitType, string> = {
	einstieg: mdiFlagOutline,
	erklaerung: mdiLightbulbOnOutline,
	anleitung: mdiFormatListNumbered,
	referenz: mdiTableLarge,
	problemloesung: mdiWrenchOutline,
};
