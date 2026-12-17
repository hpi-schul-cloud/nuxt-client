/** Routes of the help center (must match src/router/routes.ts) */
export const HELP_ROUTE = "/help";
export const UNIT_ROUTE_PREFIX = "/help/articles/";

export const unitPath = (id: string, anchor?: string) => `${UNIT_ROUTE_PREFIX}${id}${anchor ? `#${anchor}` : ""}`;
export const topicPath = (id: string) => (id === "einstieg" ? "/help/first-steps" : `/help/topics/${id}`);
export const guidePath = (id: string) => `/help/guides/${id}`;
export const searchPath = (query: string) => `/help/search?q=${encodeURIComponent(query)}`;
/** Contact assistant of the help center */
export const CONTACT_PATH = "/help/contact";
/** Contact referring to the last read unit (preselects the area and names the unit in the message) */
export const contactPath = (fromUnit?: string | null) =>
	fromUnit ? `${CONTACT_PATH}?from=${encodeURIComponent(fromUnit)}` : CONTACT_PATH;
