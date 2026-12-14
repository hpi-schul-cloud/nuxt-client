// @ts-check
/**
 * Reads the pixel size from the header of PNG, GIF, WebP, JPEG and SVG files (no dependency).
 * Used to give <img> width/height: avoids layout shifts and lets loading="lazy" work
 * (without a size, all images are 0 px high before loading and count as visible).
 */
import { readFileSync } from "node:fs";

/**
 * @param {string} file
 * @returns {{ width: number, height: number } | undefined}
 */
export const readImageSize = (file) => {
	try {
		return parse(readFileSync(file));
	} catch {
		return undefined; // unreadable or truncated file: render without size
	}
};

/** @param {Buffer} b */
const parse = (b) => {
	const ascii = (/** @type {number} */ start, /** @type {number} */ end) => b.toString("latin1", start, end);

	if (ascii(1, 4) === "PNG") return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
	if (ascii(0, 3) === "GIF") return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
	if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
		const chunk = ascii(12, 16);
		if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
		if (chunk === "VP8L") {
			const bits = b.readUInt32LE(21);
			return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
		}
		if (chunk === "VP8X") return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
	}
	if (b[0] === 0xff && b[1] === 0xd8) {
		let i = 2;
		while (i < b.length - 9) {
			if (b[i] !== 0xff) return undefined;
			const marker = b[i + 1];
			// SOF0..SOF15 except DHT (C4), JPG (C8), DAC (CC)
			if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
				return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
			}
			i += 2 + b.readUInt16BE(i + 2);
		}
		return undefined;
	}
	const svg = ascii(0, 2000);
	if (svg.includes("<svg")) {
		const viewBox = /viewBox="[\d.-]+[ ,]+[\d.-]+[ ,]+([\d.]+)[ ,]+([\d.]+)"/.exec(svg);
		if (viewBox) return { width: Math.round(Number(viewBox[1])), height: Math.round(Number(viewBox[2])) };
	}
	return undefined;
};
