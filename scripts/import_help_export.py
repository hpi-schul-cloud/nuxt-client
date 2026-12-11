#!/usr/bin/env python3
"""Import the published help subtree from a Confluence space export."""

from __future__ import annotations

import argparse
import html
import json
import re
import shutil
import zipfile
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse
from xml.etree import ElementTree as ET


ROOT_PAGE_ID = "13828239"
EXTRA_PAGE_IDS = {"485132545", "40304731", "40304726", "40304667", "40304728"}
FEATURED_PAGE_IDS = ["40304731", "40304726", "40304667", "40304728"]
HELP_URL_PREFIX = "/help/articles/"


def properties(element: ET.Element) -> dict[str, str]:
	values: dict[str, str] = {}
	for child in element:
		if child.tag == "id":
			values["id"] = "".join(child.itertext()).strip()
		elif child.tag == "property":
			values[child.attrib.get("name", "")] = "".join(child.itertext()).strip()
	return values


def load_export(archive: zipfile.ZipFile) -> tuple[dict, dict, dict]:
	pages: dict[str, dict] = {}
	bodies: dict[str, str] = {}
	attachments: dict[str, list[dict]] = defaultdict(list)

	with archive.open("entities.xml") as xml_file:
		for _, element in ET.iterparse(xml_file, events=("end",)):
			if element.tag != "object":
				continue

			kind = element.attrib.get("class")
			if kind == "Page":
				data = properties(element)
				page_id = data.get("id")
				if page_id:
					pages[page_id] = {
						"id": page_id,
						"title": data.get("title", ""),
						"status": data.get("contentStatus", ""),
						"parentId": data.get("parent", "") or None,
					}
			elif kind == "BodyContent":
				page_id = ""
				body = ""
				for child in element:
					if child.tag == "property":
						if child.attrib.get("name") == "body":
							body = "".join(child.itertext())
						elif child.attrib.get("name") == "content":
							page_id = "".join(child.itertext()).strip()
				if page_id:
					bodies[page_id] = body
			elif kind == "Attachment":
				data = properties(element)
				page_id = data.get("containerContent", "")
				if page_id:
					attachments[page_id].append(
						{
							"id": data.get("id", ""),
							"title": html.unescape(data.get("title", "")),
							"version": data.get("version", "1"),
							"status": data.get("contentStatus", ""),
						}
					)
			element.clear()

	return pages, bodies, attachments


def published_subtree(pages: dict[str, dict]) -> set[str]:
	page_ids = {ROOT_PAGE_ID}
	while True:
		children = {
			page_id
			for page_id, page in pages.items()
			if page.get("parentId") in page_ids and page_id not in page_ids
		}
		if not children:
			break
		page_ids.update(children)
	page_ids.update(EXTRA_PAGE_IDS)
	return {page_id for page_id in page_ids if pages.get(page_id, {}).get("status") == "current"}


class TextCollector(HTMLParser):
	def __init__(self) -> None:
		super().__init__()
		self.parts: list[str] = []

	def handle_data(self, data: str) -> None:
		if data.strip():
			self.parts.append(data.strip())

	def value(self) -> str:
		return re.sub(r"\s+", " ", " ".join(self.parts)).strip()


def local_name(tag: str) -> str:
	return tag.rsplit("}", 1)[-1]


def attribute(element: ET.Element, name: str, default: str = "") -> str:
	return next((value for key, value in element.attrib.items() if local_name(key) == name), default)


def node_text(element: ET.Element) -> str:
	parts: list[str] = []
	for node in element.iter():
		if local_name(node.tag) == "page":
			parts.append(attribute(node, "content-title"))
		elif local_name(node.tag) == "attachment":
			parts.append(attribute(node, "filename"))
		if node.text:
			parts.append(node.text)
		if node.tail:
			parts.append(node.tail)
	return "".join(parts).strip()


def import_help(archive_path: Path, output_root: Path) -> None:
	with zipfile.ZipFile(archive_path) as archive:
		pages, bodies, attachments = load_export(archive)
		page_ids = published_subtree(pages)
		children: dict[str, list[str]] = defaultdict(list)
		for page_id in page_ids:
			parent_id = pages[page_id].get("parentId")
			if parent_id in page_ids:
				children[parent_id].append(page_id)
		for child_ids in children.values():
			child_ids.sort(key=lambda i: pages[i]["title"].casefold())

		by_title: dict[str, str] = {}
		for page_id in sorted(page_ids):
			by_title.setdefault(pages[page_id]["title"].casefold(), page_id)

		# Only the files used by published help pages are copied into the app.
		asset_by_page_and_name: dict[tuple[str, str], str] = {}
		asset_by_attachment_id: dict[str, str] = {}
		assets_dir = output_root / "public" / "help" / "assets"
		if assets_dir.exists():
			shutil.rmtree(assets_dir)
		assets_dir.mkdir(parents=True, exist_ok=True)

		for page_id in page_ids:
			body = bodies.get(page_id, "")
			filenames = {
				html.unescape(filename)
				for filename in re.findall(r'<ri:attachment[^>]*ri:filename="([^"]+)"', body)
			}
			for filename in filenames:
				candidates = [
					attachment
					for attachment in attachments.get(page_id, [])
					if attachment["title"] == filename and attachment["status"] == "current"
				]
				for attachment in candidates:
					zip_path = f"attachments/{page_id}/{attachment['id']}/{attachment['version']}"
					try:
						info = archive.getinfo(zip_path)
					except KeyError:
						continue
					suffix = Path(filename).suffix.lower()
					output_name = f"{attachment['id']}{suffix}"
					relative_path = f"/help/assets/{page_id}/{output_name}"
					target = assets_dir / page_id / output_name
					target.parent.mkdir(parents=True, exist_ok=True)
					with archive.open(info) as source, target.open("wb") as destination:
						shutil.copyfileobj(source, destination)
					asset_by_page_and_name[(page_id, filename)] = relative_path
					asset_by_attachment_id[attachment["id"]] = relative_path
					break

		def is_legacy_docs_host(hostname: str | None) -> bool:
			if not hostname:
				return False
			parts = hostname.lower().split(".")
			return parts in [
				["docs", "dbildungscloud", "de"],
				["docs", "schul-cloud", "org"],
				["docs", "hpi-schul-cloud", "org"],
			]

		def local_href(href: str) -> str:
			href = html.unescape(href.strip())
			if not href:
				return ""
			parsed = urlparse(href)
			query = parse_qs(parsed.query)
			page_id = (query.get("pageId") or query.get("pageid") or [""])[0]
			if page_id:
				return f"{HELP_URL_PREFIX}{page_id}" if page_id in page_ids else "/help"
			attachment_match = re.search(r"/download/attachments/(\d+)/", parsed.path)
			if attachment_match and attachment_match.group(1) in asset_by_attachment_id:
				return asset_by_attachment_id[attachment_match.group(1)]
			if is_legacy_docs_host(parsed.hostname):
				return "/help"
			return href

		def replace_legacy_docs_url(match: re.Match[str]) -> str:
			return "Hilfebereich" if is_legacy_docs_host(urlparse(match.group()).hostname) else match.group()

		def append_text(parts: list[str], text: str | None) -> None:
			if text:
				text = re.sub(r"https?://[^\s<]+", replace_legacy_docs_url, text, flags=re.IGNORECASE)
				parts.append(html.escape(text, quote=False))

		def render(element: ET.Element, page_id: str) -> str:
			parts: list[str] = []
			append_text(parts, element.text)
			for child in element:
				name = local_name(child.tag)
				attrs = child.attrib
				if child.tag.startswith("{urn:ri}") and name == "attachment":
					# Attachment links are handled by their enclosing link node.
					pass
				elif child.tag.startswith("{urn:ac}") and name == "link":
					page_link = next((node for node in child.iter() if local_name(node.tag) == "page"), None)
					attachment_link = next(
						(node for node in child.iter() if local_name(node.tag) == "attachment"), None
					)
					label_node = next(
						(node for node in child.iter() if local_name(node.tag) in {"link-body", "plain-text-link-body"}),
						None,
					)
					label = render(label_node, page_id) if label_node is not None else ""
					href = ""
					if page_link is not None:
						title = attribute(page_link, "content-title").casefold()
						target_id = by_title.get(title)
						href = f"{HELP_URL_PREFIX}{target_id}" if target_id else "/help"
					elif attachment_link is not None:
						filename = html.unescape(attribute(attachment_link, "filename"))
						href = asset_by_page_and_name.get((page_id, filename), "")
					else:
						href = local_href(attribute(child, "href"))
					if not label:
						label = html.escape(
								attribute(page_link, "content-title") if page_link is not None else "Download"
						)
					if href:
						parts.append(f'<a href="{html.escape(href, quote=True)}">{label}</a>')
					else:
						parts.append(label)
				elif child.tag.startswith("{urn:ac}") and name == "image":
					attachment = next((node for node in child.iter() if local_name(node.tag) == "attachment"), None)
					if attachment is not None:
						filename = html.unescape(attribute(attachment, "filename"))
						src = asset_by_page_and_name.get((page_id, filename))
						if src:
							alt = attribute(child, "alt", attribute(child, "title", filename))
							image_attrs = [f'src="{html.escape(src, quote=True)}"', f'alt="{html.escape(alt, quote=True)}"']
							for dimension in ("width", "height"):
								value = attribute(child, dimension)
								if value:
									image_attrs.append(f'{dimension}="{html.escape(value, quote=True)}"')
							parts.append(f"<img {' '.join(image_attrs)}>")
				elif child.tag.startswith("{urn:ac}") and name == "structured-macro":
					macro = attribute(child, "name").casefold()
					if macro == "html":
						content = ""
					else:
						body_node = next((node for node in child if local_name(node.tag) == "rich-text-body"), None)
						content = render(body_node, page_id) if body_node is not None else ""
						title_node = next(
							(node for node in child if local_name(node.tag) == "parameter" and attribute(node, "name") == "title"),
							None,
						)
						title = html.escape(node_text(title_node)) if title_node is not None else ""
						if macro in {"expand", "ui-expand"}:
							parts.append(f"<details><summary>{title or 'Details'}</summary>{content}</details>")
						elif macro in {"note", "tip", "info", "warning", "panel"}:
							heading = f"<strong>{title}</strong>" if title else ""
							parts.append(
								f'<aside class="help-callout help-callout--{macro}">'
								f"{heading}{content}</aside>"
							)
						elif macro in {"children", "toc", "anchor", "linchpin-teaser-macro", "jira"}:
							pass
						elif macro == "ui-steps":
							parts.append(f'<ol class="help-steps">{content}</ol>')
						elif macro == "ui-step":
							parts.append(f"<li>{content}</li>")
						else:
							parts.append(content)
				elif child.tag.startswith("{urn:ac}") and name in {"parameter", "plain-text-body"}:
					if name == "plain-text-body":
						append_text(parts, node_text(child))
				elif child.tag.startswith("{urn:ac}") and name in {"layout", "layout-section", "layout-cell"}:
					class_name = {
						"layout": "help-layout",
						"layout-section": "help-layout-section",
						"layout-cell": "help-layout-cell",
					}[name]
					parts.append(f'<div class="{class_name}">{render(child, page_id)}</div>')
				elif child.tag.startswith("{urn:ac}") and name == "macro":
					pass
				elif child.tag.startswith("{urn:ac}") and name in {"rich-text-body", "link-body"}:
					parts.append(render(child, page_id))
				elif child.tag.startswith("{urn:ac}") and name == "plain-text-link-body":
					append_text(parts, node_text(child))
				elif child.tag.startswith("{urn:ri}"):
					pass
				else:
					tag = name.lower()
					if tag in {"script", "style", "iframe", "object", "embed"}:
						pass
					else:
						allowed_attrs = {"class", "title", "style", "colspan", "rowspan", "align", "width", "height"}
						attr_html: list[str] = []
						normalized_href = ""
						for key, value in attrs.items():
							if key.lower().startswith("on"):
								continue
							if key == "href":
								normalized_href = local_href(value)
								if normalized_href:
									attr_html.append(f'href="{html.escape(normalized_href, quote=True)}"')
							elif key in allowed_attrs:
								attr_html.append(f'{key}="{html.escape(value, quote=True)}"')
						if tag == "a":
							href = next((a for a in attr_html if a.startswith("href=")), None)
							if href and not normalized_href.startswith(("/", "mailto:")):
								attr_html.extend(['target="_blank"', 'rel="noopener noreferrer"'])
						parts.append(f"<{tag}{(' ' + ' '.join(attr_html)) if attr_html else ''}>")
						parts.append(render(child, page_id))
						if tag not in {"br", "hr", "img", "meta", "link"}:
							parts.append(f"</{tag}>")
				append_text(parts, child.tail)
			return "".join(parts)

		articles = []
		for page_id in sorted(page_ids, key=lambda i: pages[i]["title"].casefold()):
			body = bodies.get(page_id, "")
			try:
				parsed = ET.fromstring(f'<root xmlns:ac="urn:ac" xmlns:ri="urn:ri">{body}</root>')
				content = render(parsed, page_id)
			except ET.ParseError:
				plain_body = re.sub(r"https?://[^\s<]+", replace_legacy_docs_url, re.sub("<[^>]+>", " ", body), flags=re.IGNORECASE)
				content = f"<p>{html.escape(plain_body)}</p>"
			collector = TextCollector()
			collector.feed(content)
			articles.append(
				{
					"id": page_id,
					"title": pages[page_id]["title"],
					"parentId": pages[page_id].get("parentId"),
					"content": content,
					"text": collector.value(),
				}
			)

		data = {"rootId": ROOT_PAGE_ID, "featuredIds": FEATURED_PAGE_IDS, "articles": articles}
		data_dir = output_root / "public" / "help"
		data_dir.mkdir(parents=True, exist_ok=True)
		(data_dir / "articles.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
		print(f"Imported {len(articles)} published pages and {len(asset_by_page_and_name)} referenced attachments.")


def main() -> None:
	parser = argparse.ArgumentParser(description=__doc__)
	parser.add_argument("export", type=Path, help="Confluence XML ZIP export")
	parser.add_argument("--output-root", type=Path, default=Path.cwd(), help="Nuxt project root")
	args = parser.parse_args()
	import_help(args.export, args.output_root)


if __name__ == "__main__":
	main()
