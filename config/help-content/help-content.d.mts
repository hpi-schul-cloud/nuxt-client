/* Typen für help-content.mjs (Vite-Plugin und Tests sind TypeScript) */
export const DEFAULT_CONTENT_DIR: string;
export const DEFAULT_LOCALE: string;
export const UNIT_ROUTE_PREFIX: string;
export const SHORT_TEXT_MAX: number;
export const UNIT_TYPES: readonly string[];
export const AUDIENCES: readonly string[];
export const TENANTS: readonly string[];
export function slugify(text: string): string;
export function toText(markdown: string): string;
export function splitTenantText(body: string): { text: string; tenantTexts: Record<string, string> };
export function sourceHash(fm: { title: string; summary: string }, body: string): string;
export function splitFrontmatter(raw: string): { data: Record<string, unknown>; body: string };
export function renderUnit(
	body: string,
	opts: { locale: string; contentDir: string }
): {
	html: string;
	assets: string[];
	headings: { level: number; text: string; id: string; fixed: boolean }[];
	shorts: Record<string, string>;
	shortTexts: Record<string, string>;
	duplicateAnchors: string[];
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Ergebnis des Parsers, intern
export type HelpContentData = any;
export function loadHelpContent(opts?: {
	contentDir?: string;
	knownFlags?: Set<string>;
	knownSchoolFeatures?: Set<string>;
}): HelpContentData & { errors: string[]; warnings: string[]; locales: string[]; contentDir: string };
export function readKnownFeatureNames(repoRoot?: string): { knownFlags: Set<string>; knownSchoolFeatures: Set<string> };
export function requirementsOf(content: HelpContentData, unit: HelpContentData): HelpContentData;
export function buildIndex(content: HelpContentData, locale: string): HelpContentData;
export function buildSearchTexts(
	content: HelpContentData,
	locale: string
): { texts: Record<string, string>; tenantTexts: Record<string, Record<string, string>> };
export function unitSource(content: HelpContentData, locale: string, id: string): HelpContentData | undefined;
