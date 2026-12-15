/** Routen des Hilfebereichs (müssen zu src/router/routes.ts passen) */
export const HELP_ROUTE = "/help";
export const UNIT_ROUTE_PREFIX = "/help/articles/";

export const unitPath = (id: string, anchor?: string) => `${UNIT_ROUTE_PREFIX}${id}${anchor ? `#${anchor}` : ""}`;
export const topicPath = (id: string) => (id === "einstieg" ? "/help/first-steps" : `/help/topics/${id}`);
export const guidePath = (id: string) => `/help/guides/${id}`;
export const searchPath = (query: string) => `/help/search?q=${encodeURIComponent(query)}`;
/** Kontakt-Assistent des Hilfebereichs */
export const CONTACT_PATH = "/help/contact";
/** Kontakt mit Bezug auf die zuletzt gelesene Einheit (wählt den Bereich vor und nennt die Einheit in der Nachricht) */
export const contactPath = (fromUnit?: string | null) =>
	fromUnit ? `${CONTACT_PATH}?from=${encodeURIComponent(fromUnit)}` : CONTACT_PATH;
