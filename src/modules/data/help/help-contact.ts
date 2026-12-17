import type { HelpAudience } from "./types";
import { $axios } from "@/utils/api";

/**
 * Contact form of the help center: sending to the server's helpdesk (POST /v3/helpdesk/problem | wish),
 * detecting browser and operating system for display, preparing the guided description.
 *
 * The server reads browser and operating system itself from the `user-agent` header, but only with `consent`.
 * The detection here only serves to show openly what is sent along.
 */

export type HelpContactType = "problem" | "wish";

/**
 * Areas as in the old form. The values go unchanged to support (field „Problembereich“ in the ticket),
 * so do not rename them without talking to support.
 */
export const HELP_CONTACT_AREAS = [
	"Aufgaben",
	"Authentifizierung",
	"Bereiche",
	"Dateien",
	"Datenschutz",
	"Externe Tools",
	"Hilfebereich",
	"Kommunikation",
	"Kurse",
	"Mobile Nutzung",
	"Neuigkeiten",
	"Raueme",
	"Sonstige",
	"Termine",
	"Tools",
	"Uebersicht",
	"Verwaltung",
	"Zusatzangebote",
] as const;
export type HelpContactArea = (typeof HELP_CONTACT_AREAS)[number];

/** key of the UI texts per area (`pages.help.contact.area.<key>`) */
export const areaLabelKey = (area: HelpContactArea) =>
	`pages.help.contact.area.${area.toLowerCase().replace(/\s+/g, "-")}`;

/** topic of the last read unit → preselected area */
const TOPIC_AREAS: Record<string, HelpContactArea> = {
	"anmelden-und-konto": "Authentifizierung",
	raeume: "Raueme",
	"bereiche-und-inhalte": "Bereiche",
	aufgaben: "Aufgaben",
	videokonferenzen: "Kommunikation",
	"dateien-und-medien": "Dateien",
	"neuigkeiten-und-termine": "Neuigkeiten",
	schulverwaltung: "Verwaltung",
	schuljahreswechsel: "Verwaltung",
	"datenschutz-und-plattform": "Datenschutz",
};
export const areaForTopic = (topic: string | undefined): HelpContactArea | undefined =>
	topic ? TOPIC_AREAS[topic] : undefined;

/** role for „Als … möchte ich …“, prefilled from the user's own role (terms as per glossary) */
const AUDIENCE_ROLE_KEYS: Partial<Record<HelpAudience, string>> = {
	lehrende: "pages.help.contact.role.lehrende",
	lernende: "pages.help.contact.role.lernende",
	schulleitung: "pages.help.contact.role.schulleitung",
	admins: "pages.help.contact.role.admins",
};
export const roleKeyForAudience = (audience: HelpAudience): string | undefined => AUDIENCE_ROLE_KEYS[audience];

// ---------- Attachments (limits as in the server: HelpdeskFileValidationPipe)

export const HELP_CONTACT_MAX_BYTES = 5000 * 1024;
export const HELP_CONTACT_ACCEPT =
	"image/*,video/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const ALLOWED_TYPE =
	/^(image\/|video\/|application\/pdf$|application\/msword$|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document$)/;

export const isAllowedAttachment = (file: Pick<File, "type">) => ALLOWED_TYPE.test(file.type);
export const totalBytes = (files: readonly Pick<File, "size">[]) => files.reduce((sum, f) => sum + f.size, 0);
export const formatMegabytes = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1).replace(".", ",");

// ---------- Detect device (for display only)

export type HelpDeviceInfo = {
	browser?: string;
	browserVersion?: string;
	os?: string;
	deviceType: "desktop" | "tablet" | "mobile";
};

const BROWSERS: [string, RegExp][] = [
	["Edge", /Edg(?:e|A|iOS)?\/(\d+)/],
	["Opera", /(?:OPR|Opera)\/(\d+)/],
	["Samsung Internet", /SamsungBrowser\/(\d+)/],
	["Firefox", /(?:Firefox|FxiOS)\/(\d+)/],
	["Chrome", /(?:Chrome|CriOS)\/(\d+)/],
	["Safari", /Version\/(\d+(?:\.\d+)?).*Safari/],
];

const detectOs = (ua: string): string | undefined => {
	if (/Windows NT 10/.test(ua)) return "Windows 10/11";
	if (/Windows NT/.test(ua)) return "Windows";
	if (/iPad/.test(ua)) return "iPadOS";
	const ios = /(?:iPhone|iPod).*OS (\d+)/.exec(ua);
	if (ios) return `iOS ${ios[1]}`;
	const android = /Android (\d+(?:\.\d+)?)/.exec(ua);
	if (android) return `Android ${android[1]}`;
	if (/CrOS/.test(ua)) return "ChromeOS";
	const mac = /Mac OS X (\d+)[._](\d+)/.exec(ua);
	if (mac) return `macOS ${mac[1]}.${mac[2]}`;
	if (/Macintosh/.test(ua)) return "macOS";
	if (/Linux/.test(ua)) return "Linux";
	return undefined;
};

export const detectDevice = (ua: string): HelpDeviceInfo => {
	let browser: string | undefined;
	let browserVersion: string | undefined;
	for (const [name, pattern] of BROWSERS) {
		const match = pattern.exec(ua);
		if (match) {
			browser = name;
			browserVersion = match[1];
			break;
		}
	}
	const deviceType =
		/iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))
			? "tablet"
			: /Mobi|iPhone|iPod/.test(ua)
				? "mobile"
				: "desktop";
	return { browser, browserVersion, os: detectOs(ua), deviceType };
};

// ---------- Description from the guiding questions

export type HelpProblemParts = { goal: string; happened: string; since: string };

/** Combines the answers to the guiding questions and the context (last read help) into a problem description */
export const buildProblemDescription = (
	parts: HelpProblemParts,
	labels: { goal: string; happened: string; since: string; context: string },
	context?: string
): string =>
	[
		[labels.goal, parts.goal],
		[labels.happened, parts.happened],
		[labels.since, parts.since],
		[labels.context, context ?? ""],
	]
		.filter(([, value]) => value.trim() !== "")
		.map(([label, value]) => `${label}:\n${value.trim()}`)
		.join("\n\n");

// ---------- Sending

type Common = {
	subject: string;
	replyEmail: string;
	problemArea: string[];
	device?: string;
	consent: boolean;
	files?: File[];
};
export type HelpProblemMessage = Common & { type: "problem"; problemDescription: string };
export type HelpWishMessage = Common & {
	type: "wish";
	role: string;
	desire: string;
	benefit: string;
	acceptanceCriteria?: string;
};
export type HelpContactMessage = HelpProblemMessage | HelpWishMessage;

/** form data as in the old form (multipart, so that attachments are included) */
export const toHelpdeskFormData = (message: HelpContactMessage): FormData => {
	const data = new FormData();
	data.append("supportType", message.type);
	data.append("subject", message.subject.trim());
	data.append("replyEmail", message.replyEmail.trim());
	for (const area of message.problemArea) data.append("problemArea[]", area);
	if (message.device?.trim()) data.append("device", message.device.trim());
	// without consent the field is missing entirely: the server then reads no device
	if (message.consent) data.append("consent", "true");
	if (message.type === "problem") {
		data.append("problemDescription", message.problemDescription);
	} else {
		data.append("role", message.role.trim());
		data.append("desire", message.desire.trim());
		data.append("benefit", message.benefit.trim());
		if (message.acceptanceCriteria?.trim()) data.append("acceptanceCriteria", message.acceptanceCriteria.trim());
	}
	for (const file of message.files ?? []) data.append("files", file);
	return data;
};

export const sendHelpdeskMessage = async (message: HelpContactMessage): Promise<void> => {
	await $axios.post(`/v3/helpdesk/${message.type}`, toHelpdeskFormData(message));
};
