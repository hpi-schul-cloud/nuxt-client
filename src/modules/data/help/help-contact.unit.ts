import {
	areaForTopic,
	areaLabelKey,
	buildProblemDescription,
	detectDevice,
	HELP_CONTACT_AREAS,
	HELP_CONTACT_MAX_BYTES,
	isAllowedAttachment,
	sendHelpdeskMessage,
	toHelpdeskFormData,
	totalBytes,
} from "./help-contact";
import { initializeAxios } from "@/utils/api";
import type { AxiosInstance } from "axios";

const UA = {
	chromeWindows:
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
	edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70",
	firefoxMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:133.0) Gecko/20100101 Firefox/133.0",
	safariIphone:
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
	ipad: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
	androidTablet:
		"Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
	androidPhone:
		"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
};

describe("help contact", () => {
	describe("detectDevice", () => {
		it.each([
			["chromeWindows", { browser: "Chrome", browserVersion: "131", os: "Windows 10/11", deviceType: "desktop" }],
			["edge", { browser: "Edge", browserVersion: "131", os: "Windows 10/11", deviceType: "desktop" }],
			["firefoxMac", { browser: "Firefox", browserVersion: "133", os: "macOS 14.5", deviceType: "desktop" }],
			["safariIphone", { browser: "Safari", browserVersion: "18.1", os: "iOS 18", deviceType: "mobile" }],
			["ipad", { browser: "Safari", browserVersion: "17.0", os: "iPadOS", deviceType: "tablet" }],
			["androidTablet", { browser: "Chrome", browserVersion: "131", os: "Android 14", deviceType: "tablet" }],
			["androidPhone", { browser: "Chrome", browserVersion: "131", os: "Android 14", deviceType: "mobile" }],
		] as const)("should recognise %s", (name, expected) => {
			expect(detectDevice(UA[name])).toEqual(expected);
		});

		it("should fall back to a desktop without names for unknown agents", () => {
			expect(detectDevice("curl/8.0")).toEqual({
				browser: undefined,
				browserVersion: undefined,
				os: undefined,
				deviceType: "desktop",
			});
		});
	});

	describe("areas", () => {
		it("should keep the values the support knows from the old form", () => {
			expect(HELP_CONTACT_AREAS).toContain("Raueme");
			expect(HELP_CONTACT_AREAS).toContain("Sonstige");
			expect(HELP_CONTACT_AREAS).toHaveLength(18);
		});

		it("should build text keys and preselect an area for a topic", () => {
			expect(areaLabelKey("Externe Tools")).toBe("pages.help.contact.area.externe-tools");
			expect(areaForTopic("raeume")).toBe("Raueme");
			expect(areaForTopic("einstieg")).toBeUndefined();
			expect(areaForTopic(undefined)).toBeUndefined();
		});
	});

	describe("attachments", () => {
		it("should allow images, videos, PDF and Word like the server", () => {
			expect(isAllowedAttachment({ type: "image/png" })).toBe(true);
			expect(isAllowedAttachment({ type: "video/mp4" })).toBe(true);
			expect(isAllowedAttachment({ type: "application/pdf" })).toBe(true);
			expect(isAllowedAttachment({ type: "application/msword" })).toBe(true);
			expect(
				isAllowedAttachment({ type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })
			).toBe(true);
			expect(isAllowedAttachment({ type: "application/zip" })).toBe(false);
			expect(isAllowedAttachment({ type: "" })).toBe(false);
		});

		it("should add up the sizes against the 5 MB limit", () => {
			expect(totalBytes([{ size: 1000 }, { size: 2000 }])).toBe(3000);
			expect(HELP_CONTACT_MAX_BYTES).toBe(5000 * 1024);
		});
	});

	describe("buildProblemDescription", () => {
		const labels = { goal: "Ziel", happened: "Was passiert ist", since: "Seit wann", context: "Zuletzt gelesen" };

		it("should join the answered questions and skip empty ones", () => {
			const text = buildProblemDescription({ goal: " Raum anlegen ", happened: "Fehler 500", since: "" }, labels);
			expect(text).toBe("Ziel:\nRaum anlegen\n\nWas passiert ist:\nFehler 500");
		});

		it("should name the help unit read last", () => {
			const text = buildProblemDescription({ goal: "", happened: "Fehler", since: "" }, labels, "Raum (/help/x)");
			expect(text).toBe("Was passiert ist:\nFehler\n\nZuletzt gelesen:\nRaum (/help/x)");
		});
	});

	describe("toHelpdeskFormData", () => {
		it("should send a problem like the old form", () => {
			const file = new File(["x"], "bild.png", { type: "image/png" });
			const data = toHelpdeskFormData({
				type: "problem",
				subject: " Datei geht nicht ",
				replyEmail: "a@b.de",
				problemArea: ["Dateien", "Raueme"],
				device: "",
				consent: true,
				problemDescription: "Text",
				files: [file],
			});
			expect(data.get("supportType")).toBe("problem");
			expect(data.get("subject")).toBe("Datei geht nicht");
			expect(data.getAll("problemArea[]")).toEqual(["Dateien", "Raueme"]);
			expect(data.has("device")).toBe(false);
			expect(data.get("consent")).toBe("true");
			expect(data.get("problemDescription")).toBe("Text");
			expect(data.getAll("files")).toHaveLength(1);
		});

		it("should leave out the consent when it is not given, so the server reads no device", () => {
			const data = toHelpdeskFormData({
				type: "wish",
				subject: "Sortieren",
				replyEmail: "a@b.de",
				problemArea: ["Aufgaben"],
				consent: false,
				role: "Lernbegleitung",
				desire: "sortieren",
				benefit: "schneller finden",
				acceptanceCriteria: " ",
			});
			expect(data.has("consent")).toBe(false);
			expect(data.get("role")).toBe("Lernbegleitung");
			expect(data.has("acceptanceCriteria")).toBe(false);
			expect(data.has("problemDescription")).toBe(false);
		});
	});

	describe("sendHelpdeskMessage", () => {
		it("should post to the helpdesk endpoint of the message type", async () => {
			const post = vi.fn().mockResolvedValue({});
			initializeAxios({ post } as unknown as AxiosInstance);
			await sendHelpdeskMessage({
				type: "wish",
				subject: "s",
				replyEmail: "a@b.de",
				problemArea: ["Tools"],
				consent: true,
				role: "r",
				desire: "d",
				benefit: "b",
			});
			expect(post).toHaveBeenCalledWith("/v3/helpdesk/wish", expect.any(FormData));
		});
	});
});
