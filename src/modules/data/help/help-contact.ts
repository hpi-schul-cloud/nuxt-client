import type { HelpAudience } from "./types";
import { $axios } from "@/utils/api";

/**
 * Kontaktformular des Hilfebereichs: Senden an den Helpdesk des Servers (POST /v3/helpdesk/problem | wish),
 * Erkennen von Browser und Betriebssystem für die Anzeige, Aufbereiten der geführten Beschreibung.
 *
 * Der Server liest Browser und Betriebssystem selbst aus der Kopfzeile `user-agent`, aber nur mit `consent`.
 * Die Erkennung hier dient allein dazu, offen zu zeigen, was mitgeschickt wird.
 */

export type HelpContactType = "problem" | "wish";

/**
 * Bereiche wie im alten Formular. Die Werte gehen unverändert an den Support (Feld „Problembereich“ im Ticket),
 * deshalb nicht umbenennen, ohne mit dem Support zu sprechen.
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

/** Schlüssel der Oberflächentexte je Bereich (`pages.help.contact.area.<schlüssel>`) */
export const areaLabelKey = (area: HelpContactArea) =>
	`pages.help.contact.area.${area.toLowerCase().replace(/\s+/g, "-")}`;

/** Thema der zuletzt gelesenen Einheit → vorausgewählter Bereich */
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

/** Rolle für „Als … möchte ich …“, vorausgefüllt aus der eigenen Rolle (Begriffe laut Glossar) */
const AUDIENCE_ROLE_KEYS: Partial<Record<HelpAudience, string>> = {
	lehrende: "pages.help.contact.role.lehrende",
	lernende: "pages.help.contact.role.lernende",
	schulleitung: "pages.help.contact.role.schulleitung",
	admins: "pages.help.contact.role.admins",
};
export const roleKeyForAudience = (audience: HelpAudience): string | undefined => AUDIENCE_ROLE_KEYS[audience];

// ---------- Anhänge (Grenzen wie im Server: HelpdeskFileValidationPipe)

export const HELP_CONTACT_MAX_BYTES = 5000 * 1024;
export const HELP_CONTACT_ACCEPT =
	"image/*,video/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const ALLOWED_TYPE =
	/^(image\/|video\/|application\/pdf$|application\/msword$|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document$)/;

export const isAllowedAttachment = (file: Pick<File, "type">) => ALLOWED_TYPE.test(file.type);
export const totalBytes = (files: readonly Pick<File, "size">[]) => files.reduce((sum, f) => sum + f.size, 0);
export const formatMegabytes = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1).replace(".", ",");

// ---------- Gerät erkennen (nur zur Anzeige)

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

// ---------- Beschreibung aus den Leitfragen

export type HelpProblemParts = { goal: string; happened: string; since: string };

/** Fügt die Antworten auf die Leitfragen und den Kontext (zuletzt gelesene Hilfe) zu einer Problembeschreibung zusammen */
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

// ---------- Senden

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

/** Formulardaten wie beim alten Formular (multipart, damit Anhänge mitgehen) */
export const toHelpdeskFormData = (message: HelpContactMessage): FormData => {
	const data = new FormData();
	data.append("supportType", message.type);
	data.append("subject", message.subject.trim());
	data.append("replyEmail", message.replyEmail.trim());
	for (const area of message.problemArea) data.append("problemArea[]", area);
	if (message.device?.trim()) data.append("device", message.device.trim());
	// ohne Zustimmung fehlt das Feld ganz: der Server liest dann kein Gerät aus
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
