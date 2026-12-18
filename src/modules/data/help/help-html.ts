/**
 * Processing of a unit's HTML in the browser: remove blocks of other instances and sections about disabled
 * features.
 */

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
