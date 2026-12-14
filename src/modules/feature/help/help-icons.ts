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
 * Icons aus den Inhalten (topics.yml, guides/*.yml) per Name. Bewusst eine feste Liste statt aller @mdi/js-Icons,
 * damit der Bundle klein bleibt. Ein neues Icon in den Inhalten → hier ergänzen (sonst erscheint das Fragezeichen).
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
