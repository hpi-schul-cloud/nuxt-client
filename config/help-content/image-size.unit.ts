import { readImageSize } from "./image-size.mjs";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("readImageSize", () => {
	let dir: string;
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "help-size-"));
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	const file = (name: string, content: Buffer | string) => {
		writeFileSync(join(dir, name), content);
		return join(dir, name);
	};

	it("should read PNG headers", () => {
		const png = Buffer.alloc(24);
		png.write("\x89PNG\r\n\x1a\n", 0, "latin1");
		png.writeUInt32BE(800, 16);
		png.writeUInt32BE(600, 20);
		expect(readImageSize(file("a.png", png))).toEqual({ width: 800, height: 600 });
	});

	it("should read GIF headers", () => {
		const gif = Buffer.alloc(10);
		gif.write("GIF89a", 0, "latin1");
		gif.writeUInt16LE(320, 6);
		gif.writeUInt16LE(200, 8);
		expect(readImageSize(file("a.gif", gif))).toEqual({ width: 320, height: 200 });
	});

	it("should read the viewBox of SVGs", () => {
		expect(readImageSize(file("a.svg", '<svg viewBox="0 0 560 270.5"></svg>'))).toEqual({ width: 560, height: 271 });
	});

	it("should return undefined for unknown, truncated or missing files", () => {
		expect(readImageSize(file("a.txt", "hallo"))).toBeUndefined();
		expect(readImageSize(file("b.png", "\x89PNG"))).toBeUndefined();
		expect(readImageSize(join(dir, "fehlt.png"))).toBeUndefined();
	});
});
