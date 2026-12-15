import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(repoRoot, "docs/help");
const outputRoot = path.join(repoRoot, "public/help");

const escapeHtml = (value) =>
	value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const linkTarget = (target) => target.replace(/\.md(?=[#?]|$)/, ".html");

const renderInline = (text) => {
	const escaped = escapeHtml(text);
	return escaped
		.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_match, alt, url) => {
			return `<img src="${linkTarget(url)}" alt="${alt}" loading="lazy">`;
		})
		.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, url) => {
			const target = linkTarget(url);
			const external = /^https?:\/\//i.test(target);
			return `<a href="${target}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>`;
		})
		.replace(/`([^`]+)`/g, "<code>$1</code>")
		.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
		.replace(/\*([^*]+)\*/g, "<em>$1</em>");
};

const renderMarkdown = (markdown) => {
	const lines = markdown.replaceAll("\r\n", "\n").split("\n");
	const html = [];
	let paragraph = [];
	let list = null;
	let code = null;

	const flushParagraph = () => {
		if (paragraph.length) html.push(`<p>${renderInline(paragraph.join(" "))}</p>`);
		paragraph = [];
	};
	const closeList = () => {
		if (list) html.push(`</${list}>`);
		list = null;
	};

	for (const line of lines) {
		if (line.startsWith("```")) {
			flushParagraph();
			closeList();
			if (code) {
				html.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
				code = null;
			} else {
				code = [];
			}
			continue;
		}
		if (code) {
			code.push(line);
			continue;
		}

		const heading = /^(#{1,6})\s+(.+)$/.exec(line);
		const listItem = /^\s*(?:[-*+]\s+|\d+\.\s+)(.*)$/.exec(line);
		const quote = /^>\s?(.*)$/.exec(line);
		if (heading || listItem || quote || !line.trim()) flushParagraph();
		if (!listItem) closeList();
		if (heading) {
			const level = heading[1].length;
			html.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
		} else if (listItem) {
			const nextList = /^\s*\d+\./.test(line) ? "ol" : "ul";
			if (list !== nextList) {
				closeList();
				html.push(`<${nextList}>`);
				list = nextList;
			}
			html.push(`<li>${renderInline(listItem[1])}</li>`);
		} else if (quote) {
			html.push(`<blockquote>${renderInline(quote[1])}</blockquote>`);
		} else if (["---", "***", "___"].includes(line.trim())) {
			html.push("<hr>");
		} else if (line.trim()) {
			paragraph.push(line.trim());
		}
	}
	flushParagraph();
	closeList();
	return html.join("\n");
};

const findMarkdown = async (dir) => {
	const entries = await readdir(dir, { withFileTypes: true });
	const nested = await Promise.all(
		entries.map(async (entry) => {
			const filePath = path.join(dir, entry.name);
			if (entry.isDirectory()) return entry.name === "assets" ? [] : findMarkdown(filePath);
			return entry.name.endsWith(".md") ? [filePath] : [];
		}),
	);
	return nested.flat();
};

const docs = [];
for (const filePath of await findMarkdown(sourceRoot)) {
	const markdown = await readFile(filePath, "utf8");
	const relative = path.relative(sourceRoot, filePath).replaceAll(path.sep, "/");
	const slug = relative.slice(0, -3).replaceAll("/", "--");
	const title = markdown.match(/^#\s+(.+)$/m)?.[1] ?? slug;
	const plainText = markdown
		.replace(/!?(\[[^\]]*\])\([^)]+\)/g, "$1")
		.replace(/[#*_`>-]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	docs.push({ title, slug, html: renderMarkdown(markdown), plainText });
}

if (docs.length === 0) throw new Error(`No Markdown pages found in ${sourceRoot}`);

await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });
await cp(path.join(sourceRoot, "assets"), path.join(outputRoot, "assets"), { recursive: true });

const confluencePages = JSON.parse(await readFile(path.join(sourceRoot, "confluence-pages.json"), "utf8"));

const navigation = docs
	.map(({ title, slug }) => `<a href="${slug}.html">${escapeHtml(title)}</a>`)
	.join("\n");
await writeFile(
	path.join(outputRoot, "styles.css"),
	":root{font:16px/1.6 system-ui,sans-serif;color:#202124;background:#f5f7fa}*{box-sizing:border-box}body{margin:0}.layout{display:grid;grid-template-columns:18rem minmax(0,1fr);min-height:100vh}aside{padding:1.25rem;background:white;border-right:1px solid #d7dce2}main{max-width:70rem;padding:2rem 4vw}aside a{display:block;padding:.3rem 0;color:#174a7e;text-decoration:none}a{color:#075a9c}input{width:100%;padding:.65rem;border:1px solid #89939e;border-radius:.3rem}#results:empty{display:none}#results a{display:block;padding:.3rem 0}img{max-width:100%;height:auto}pre{overflow:auto;padding:1rem;background:#eee}code{font-family:ui-monospace,monospace}blockquote{border-left:4px solid #9aa;padding-left:1rem;color:#444}@media(max-width:700px){.layout{grid-template-columns:1fr}aside{border-right:0;border-bottom:1px solid #d7dce2}main{padding:1.25rem}}\n",
);
await writeFile(
	path.join(outputRoot, "search.js"),
	"const input=document.querySelector('#search');const results=document.querySelector('#results');let docs=[];fetch('./search-index.json').then(r=>r.json()).then(data=>docs=data);input.addEventListener('input',()=>{const q=input.value.trim().toLocaleLowerCase();results.replaceChildren();if(q.length<2)return;for(const d of docs.filter(x=>x.text.toLocaleLowerCase().includes(q)).slice(0,25)){const a=document.createElement('a');a.href=d.url;a.textContent=d.title;results.append(a)}});\n",
);
await writeFile(
	path.join(outputRoot, "search-index.json"),
	JSON.stringify(docs.map(({ title, slug, plainText }) => ({ title, url: `${slug}.html`, text: plainText }))),
);

for (const doc of docs) {
	const page = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(doc.title)} – dBildungscloud Hilfe</title><link rel="stylesheet" href="./styles.css"></head><body><div class="layout"><aside><a href="./index.html"><strong>dBildungscloud Hilfe</strong></a><label for="search">Dokumentation durchsuchen</label><input id="search" type="search" autocomplete="off"><div id="results" aria-live="polite"></div><nav>${navigation}</nav></aside><main>${doc.html}</main></div><script nonce="**CSP_NONCE**" src="./search.js" defer></script></body></html>`;
	await writeFile(path.join(outputRoot, `${doc.slug}.html`), page);
}

for (const [pageId, slug] of Object.entries(confluencePages)) {
	const aliasDir = path.join(outputRoot, "confluence", pageId);
	await mkdir(aliasDir, { recursive: true });
	const destination = `/help/${slug}.html`;
	const alias = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${destination}"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dokumentation wird geöffnet</title></head><body><p><a href="${destination}">Dokumentation öffnen</a></p></body></html>`;
	await writeFile(path.join(aliasDir, "index.html"), alias);
}

await mkdir(path.join(outputRoot, "confluence"), { recursive: true });
await writeFile(
	path.join(outputRoot, "confluence", "index.html"),
	'<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hilfeartikel nicht gefunden</title><link rel="stylesheet" href="../styles.css"></head><body><main><h1>Hilfeartikel nicht gefunden</h1><p>Für diese Artikelnummer ist noch keine lokale Seite hinterlegt.</p><p><a href="../index.html">Zur Dokumentation und Suche</a></p></main></body></html>',
);
