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

const MARKDOWN_TAGS = [
	...RICH_TEXT_TAGS.filter((t) => t !== "figure"),
	"h1",
	"h2",
	"h3",
	"h6",
	"pre",
	"del",
	"img",
	"details",
	"summary",
];

const MARKDOWN_ATTRS = ["href", "name", "target", "rel", "src", "alt", "title"];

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
	/** For HTML rendered from markdown (e.g. release notes): headings, code blocks and images, no inline styles. */
	markdown: {
		ALLOWED_TAGS: MARKDOWN_TAGS,
		ALLOWED_ATTR: MARKDOWN_ATTRS,
	},
};
