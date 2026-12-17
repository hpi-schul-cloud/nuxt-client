/**
 * Processing of a unit's HTML in the browser: remove blocks of other instances and sections about disabled
 * features, extract sections and short texts for the context help, detect short texts.
 */

/** maximum length of a text for the small window of the context help (like SHORT_TEXT_MAX in the parser) */
export const SHORT_TEXT_MAX = 300;

const parse = (html: string) => new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");

/**
 * Removes blocks of other instances (`::: tenant brb` → `<div class="help-tenant" data-tenants="brb">`).
 * Without a known instance (development) all blocks stay, marked via data-tenants.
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

/** Removes sections: the heading with the ID and everything up to the next heading of the same or higher level */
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
 * Content of a section (without heading) or of a short text (`::: kurz`, without frame).
 * "" for an unknown anchor.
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
 * Is a text short enough for the small window? At most SHORT_TEXT_MAX characters, no image, list or table.
 * Everything else needs space and appears in the side panel.
 */
export const isShortText = (html: string): boolean => {
	if (/<(img|ol|ul|table|h[2-6])\b/i.test(html)) return false;
	const text = html
		.replace(/<[^>]+>/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	return text.length > 0 && text.length <= SHORT_TEXT_MAX;
};
