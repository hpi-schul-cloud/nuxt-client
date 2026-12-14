/**
 * Bearbeitung des HTML einer Einheit im Browser: fremde Instanzblöcke und Abschnitte zu abgeschalteten
 * Funktionen entfernen, Abschnitte und Kurztexte für die Kontexthilfe herauslösen, kurze Texte erkennen.
 */

/** Höchstlänge eines Textes für das kleine Fenster der Kontexthilfe (wie SHORT_TEXT_MAX im Parser) */
export const SHORT_TEXT_MAX = 300;

const parse = (html: string) => new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");

/**
 * Entfernt Blöcke anderer Instanzen (`::: tenant brb` → `<div class="help-tenant" data-tenants="brb">`).
 * Ohne bekannte Instanz (Entwicklung) bleiben alle Blöcke, gekennzeichnet über data-tenants.
 */
export const filterTenantBlocks = (html: string, tenant: string | undefined): string => {
	if (!tenant || !html.includes("data-tenants=")) return html;
	const doc = parse(html);
	doc.querySelectorAll<HTMLElement>("[data-tenants]").forEach((el) => {
		const tenants = (el.dataset.tenants ?? "").split(/\s+/).filter(Boolean);
		if (tenants.includes(tenant)) el.replaceWith(...Array.from(el.childNodes));
		else el.remove();
	});
	return doc.body.innerHTML;
};

const headingLevel = (el: Element): number | undefined => {
	const match = /^H([1-6])$/.exec(el.tagName);
	return match ? Number(match[1]) : undefined;
};

/** Entfernt Abschnitte: die Überschrift mit der ID und alles bis zur nächsten Überschrift gleicher oder höherer Ebene */
export const removeSections = (html: string, sectionIds: readonly string[]): string => {
	if (!sectionIds.length) return html;
	const doc = parse(html);
	for (const id of sectionIds) {
		const heading = doc.getElementById(id);
		const level = heading ? headingLevel(heading) : undefined;
		if (!heading || !level) continue;
		let next = heading.nextSibling;
		heading.remove();
		while (next) {
			const after = next.nextSibling;
			const nextLevel = next instanceof Element ? headingLevel(next) : undefined;
			if (nextLevel && nextLevel <= level) break;
			next.remove();
			next = after;
		}
	}
	return doc.body.innerHTML;
};

/**
 * Inhalt eines Abschnitts (ohne Überschrift) oder eines Kurztexts (`::: kurz`, ohne Rahmen).
 * "" für einen unbekannten Anker.
 */
export const extractPart = (html: string, anchor: string): string => {
	const doc = parse(html);
	const el = doc.getElementById(anchor);
	if (!el) return "";
	if (el.classList.contains("help-short")) return el.innerHTML.trim();
	const level = headingLevel(el);
	if (!level) return el.outerHTML;
	const out: string[] = [];
	let next = el.nextSibling;
	while (next) {
		const nextLevel = next instanceof Element ? headingLevel(next) : undefined;
		if (nextLevel && nextLevel <= level) break;
		out.push(next instanceof Element ? next.outerHTML : (next.textContent ?? ""));
		next = next.nextSibling;
	}
	return out.join("").trim();
};

/**
 * Ist ein Text kurz genug für das kleine Fenster? Höchstens SHORT_TEXT_MAX Zeichen, ohne Bild, Liste oder Tabelle.
 * Alles andere braucht Platz und erscheint in der Seitenleiste.
 */
export const isShortText = (html: string): boolean => {
	if (/<(img|ol|ul|table|h[2-6])\b/i.test(html)) return false;
	const text = html
		.replace(/<[^>]+>/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	return text.length > 0 && text.length <= SHORT_TEXT_MAX;
};
