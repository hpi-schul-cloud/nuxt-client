const RICH_TEXT_TAGS = [
	"h4",
	"h5",
	"p",
	"span",
	"br",
	"strong",
	"b",
	"i",
	"em",
	"u",
	"s",
	"code",
	"sup",
	"sub",
	"mark",
	"blockquote",
	"ul",
	"ol",
	"li",
	"hr",
	"table",
	"thead",
	"tbody",
	"tr",
	"td",
	"th",
	"a",
	"figure",
];

const RICH_TEXT_ATTRS = ["class", "href", "name", "target", "style", "rel"];

const HELP_ARTICLE_TAGS = [
	...RICH_TEXT_TAGS,
	"h1",
	"h2",
	"h3",
	"h6",
	"div",
	"aside",
	"details",
	"summary",
	"img",
];

const HELP_ARTICLE_ATTRS = [...RICH_TEXT_ATTRS, "src", "alt", "width", "height", "colspan", "rowspan", "align"];

export default {
	richText: {
		ALLOWED_TAGS: RICH_TEXT_TAGS,
		ALLOWED_ATTR: RICH_TEXT_ATTRS,
	},
	/** Same as richText but <a> tags are stripped (text content preserved).
	 *  Use when the surrounding element is itself an anchor to avoid nesting. */
	richTextNoLinks: {
		ALLOWED_TAGS: RICH_TEXT_TAGS.filter((t) => t !== "a"),
		ALLOWED_ATTR: RICH_TEXT_ATTRS,
	},
	helpArticle: {
		ALLOWED_TAGS: HELP_ARTICLE_TAGS,
		ALLOWED_ATTR: HELP_ARTICLE_ATTRS,
	},
};
