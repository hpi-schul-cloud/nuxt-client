export { audienceForRoles, useHelpCenterStore } from "./help-center.store";
export type {
	HelpContactArea,
	HelpContactMessage,
	HelpContactType,
	HelpDeviceInfo,
	HelpProblemParts,
} from "./help-contact";
export {
	areaForTopic,
	areaLabelKey,
	buildProblemDescription,
	detectDevice,
	formatMegabytes,
	HELP_CONTACT_ACCEPT,
	HELP_CONTACT_AREAS,
	HELP_CONTACT_MAX_BYTES,
	isAllowedAttachment,
	roleKeyForAudience,
	sendHelpdeskMessage,
	toHelpdeskFormData,
	totalBytes,
} from "./help-contact";
export type { HelpFeatureState } from "./help-features";
export { isHelpAvailable } from "./help-features";
export type { HelpFlag } from "./help-flags";
export { HELP_FLAGS, isHelpFlagOn, LOCAL_FLAGS_KEY, useHelpFlags } from "./help-flags";
export { extractPart, filterTenantBlocks, isShortText, removeSections, SHORT_TEXT_MAX } from "./help-html";
export { fitsAudience, HelpRepository, isForTenant, TYPE_ORDER } from "./help-repository";
export type { HelpSearch } from "./help-search";
export { createHelpSearch, normalizeTerm } from "./help-search";
export type { HelpSurface, HelpTelemetryEvent, HelpTelemetryRecord } from "./help-telemetry";
export { resetHelpTelemetry, setHelpTelemetrySink, useHelpTelemetry } from "./help-telemetry";
export type {
	HelpAudience,
	HelpContextEntry,
	HelpContextForm,
	HelpContextTarget,
	HelpGuide,
	HelpGuideNode,
	HelpGuideOption,
	HelpHeading,
	HelpHome,
	HelpIndex,
	HelpSearchHit,
	HelpSearchTexts,
	HelpTenant,
	HelpTopic,
	HelpTopicGroup,
	HelpUnit,
	HelpUnitType,
} from "./types";
export { HELP_AUDIENCES, HELP_TENANTS, HELP_UNIT_TYPES } from "./types";
