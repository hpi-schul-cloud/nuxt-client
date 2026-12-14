import { toUnicode } from "punycode/";

const LATIN_LABEL = /^[a-z0-9äöüßáéíóúñ-]+$/;
const CYRILLIC_LABEL = /^[0-9абвгґдеєжзиіїйклмнопрстуфхцчшщьюя-]+$/;
const HAS_SPECIAL_LETTER = /[^a-z0-9-]/;

const isAceLabel = (label: string): boolean => label.startsWith("xn--");

const getScript = (label: string): "latin" | "cyrillic" | undefined => {
	if (LATIN_LABEL.test(label)) return "latin";
	if (CYRILLIC_LABEL.test(label)) return "cyrillic";
	return undefined;
};

const passesHomographCheck = (asciiLabels: string[], unicodeLabels: string[]): boolean => {
	const topLevelDomain = unicodeLabels.filter((label) => label !== "").pop() ?? "";
	const isCyrillicTopLevelDomain = getScript(topLevelDomain) === "cyrillic";

	return asciiLabels.every((asciiLabel, index) => {
		if (!isAceLabel(asciiLabel)) return true;

		const unicodeLabel = unicodeLabels[index];

		if (!HAS_SPECIAL_LETTER.test(unicodeLabel)) return false;

		const script = getScript(unicodeLabel);
		return script === "latin" || (script === "cyrillic" && isCyrillicTopLevelDomain);
	});
};

export const safeDecodePunycodeHostname = (hostname: string): string => {
	const asciiLabels = hostname.split(".");
	if (!asciiLabels.some(isAceLabel)) return hostname;

	try {
		const unicodeLabels = asciiLabels.map((label) => toUnicode(label));

		return passesHomographCheck(asciiLabels, unicodeLabels) ? unicodeLabels.join(".") : hostname;
	} catch {
		// invalid punycode
		return hostname;
	}
};

export const safeDecodePunycodeUrl = (url: string): string => {
	try {
		const { hostname } = new URL(url);
		const decodedHostname = safeDecodePunycodeHostname(hostname);
		if (decodedHostname === hostname) return url;

		const hostnameStart = url.toLowerCase().indexOf(hostname);
		const hostnameEnd = hostnameStart + hostname.length;
		if (hostnameStart === -1 || url.slice(hostnameStart, hostnameEnd).toLowerCase() !== hostname) return url;

		return `${url.slice(0, hostnameStart)}${decodedHostname}${url.slice(hostnameEnd)}`;
	} catch {
		return url;
	}
};
