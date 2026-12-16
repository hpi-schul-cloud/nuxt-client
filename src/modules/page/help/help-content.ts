import adminIcon from "@/assets/img/help/admin-icon.png";
import teacherIcon from "@/assets/img/help/lehrer-icon.png";
import studentIcon from "@/assets/img/help/schueler-icon.png";
import principalIcon from "@/assets/img/help/schulleitung-icon.png";
import {
	mdiCogOutline,
	mdiFileDocumentOutline,
	mdiFilePdfBox,
	mdiFolderOpenOutline,
	mdiPresentation,
	mdiSchoolOutline,
	mdiVideoOutline,
} from "@icons/material";

export type HelpArticle = { id: string; title: string };

export type HelpCategory = HelpArticle & { articles?: HelpArticle[] };

export type HelpTopic = HelpArticle & { icon: string; categories: HelpCategory[] };

export type HelpLink = {
	titleKey: string;
	href: string;
	icon?: string;
	imgSrc?: string;
};

export const firstStepsLinks: HelpLink[] = [
	{ titleKey: "pages.help.firstSteps.students", href: "/help/confluence/40304731", imgSrc: studentIcon },
	{ titleKey: "pages.help.firstSteps.teachers", href: "/help/confluence/40304726", imgSrc: teacherIcon },
	{ titleKey: "pages.help.firstSteps.admin", href: "/help/confluence/40304667", imgSrc: adminIcon },
	{ titleKey: "pages.help.firstSteps.principal", href: "/help/confluence/40304728", imgSrc: principalIcon },
];

export const getUsageHelpLinks = (trainingUrl: string, isStudent: boolean): HelpLink[] => {
	const links: HelpLink[] = [
		{ titleKey: "pages.help.usageHelp.videoCourses", href: trainingUrl, icon: mdiVideoOutline },
		{
			titleKey: "pages.help.usageHelp.liveFormats",
			href: "https://docs.dbildungscloud.de/x/BosXBg",
			icon: mdiPresentation,
		},
		{
			titleKey: "pages.help.usageHelp.quickStart",
			href: "https://s3.hidrive.strato.com/cloud-instances/global/Dokumente/Schnellstarter_LuL.pdf",
			icon: mdiFilePdfBox,
		},
	];

	if (!isStudent) {
		links.push({ titleKey: "pages.help.usageHelp.documents", href: "/help/faq/documents", icon: mdiFolderOpenOutline });
	}

	links.push({ titleKey: "pages.help.usageHelp.releaseNotes", href: "/system/releases", icon: mdiFileDocumentOutline });

	return links;
};

/** values are sent to the helpdesk as they are, only the labels are translated */
export const helpdeskProblemAreas: { value: string; titleKey: string }[] = [
	{ value: "Aufgaben", titleKey: "pages.help.contact.problemArea.tasks" },
	{ value: "Authentifizierung", titleKey: "pages.help.contact.problemArea.authentication" },
	{ value: "Bereiche", titleKey: "pages.help.contact.problemArea.boards" },
	{ value: "Dateien", titleKey: "pages.help.contact.problemArea.files" },
	{ value: "Datenschutz", titleKey: "pages.help.contact.problemArea.privacy" },
	{ value: "Externe Tools", titleKey: "pages.help.contact.problemArea.externalTools" },
	{ value: "Hilfebereich", titleKey: "pages.help.contact.problemArea.helpArea" },
	{ value: "Kommunikation", titleKey: "pages.help.contact.problemArea.communication" },
	{ value: "Kurse", titleKey: "pages.help.contact.problemArea.courses" },
	{ value: "Mobile Nutzung", titleKey: "pages.help.contact.problemArea.mobileUse" },
	{ value: "Neuigkeiten", titleKey: "pages.help.contact.problemArea.news" },
	{ value: "Raueme", titleKey: "pages.help.contact.problemArea.rooms" },
	{ value: "Sonstige", titleKey: "pages.help.contact.problemArea.other" },
	{ value: "Termine", titleKey: "pages.help.contact.problemArea.calendar" },
	{ value: "Tools", titleKey: "pages.help.contact.problemArea.tools" },
	{ value: "Uebersicht", titleKey: "pages.help.contact.problemArea.dashboard" },
	{ value: "Verwaltung", titleKey: "pages.help.contact.problemArea.management" },
	{ value: "Zusatzangebote", titleKey: "pages.help.contact.problemArea.addOns" },
];

/** the legacy topics use font awesome names */
const topicIcons: Record<string, string> = {
	"fa-graduation-cap": mdiSchoolOutline,
	"fa-sitemap": mdiCogOutline,
};

export const getTopicIcon = (icon: string): string | undefined => topicIcons[icon];

export const isExternalLink = (href: string): boolean => !href.startsWith("/") && !href.startsWith("#");
