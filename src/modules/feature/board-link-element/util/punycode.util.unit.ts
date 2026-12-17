import { safeDecodePunycodeHostname, safeDecodePunycodeUrl } from "./punycode.util";

describe("punycode.util", () => {
	describe("safeDecodePunycodeHostname", () => {
		describe("when the hostname has no punycode labels", () => {
			it.each(["www.zdf.de", "localhost", ""])("should return %s unchanged", (hostname) => {
				expect(safeDecodePunycodeHostname(hostname)).toBe(hostname);
			});
		});

		describe("when the hostname uses special letters of a supported language", () => {
			it.each`
				language                  | hostname                                   | expected
				${"German umlaut"}        | ${"www.xn--schwierige-schler-g3b.net"}     | ${"www.schwierige-schüler.net"}
				${"German ß"}             | ${"xn--strae-oqa.de"}                      | ${"straße.de"}
				${"Spanish"}              | ${"xn--and-6ma2c.es"}                      | ${"ñandú.es"}
				${"Ukrainian"}            | ${"xn--80aikifvh.xn--j1amh"}               | ${"приклад.укр"}
				${"Ukrainian ґ"}          | ${"xn--80auie62b.xn--j1amh"}               | ${"ґанок.укр"}
				${"German and Ukrainian"} | ${"xn--bcher-kva.xn--80aikifvh.xn--j1amh"} | ${"bücher.приклад.укр"}
			`("should decode the $language hostname", ({ hostname, expected }) => {
				expect(safeDecodePunycodeHostname(hostname)).toBe(expected);
			});
		});

		describe("when the hostname must not be decoded", () => {
			it.each`
				reason                                                | decoded                  | hostname
				${"mixes Cyrillic and Latin letters (apple.com)"}     | ${"аpple.com"}           | ${"xn--pple-43d.com"}
				${"is an all-Cyrillic look-alike (apple.com)"}        | ${"аррӏе.com"}           | ${"xn--80ak6aa92e.com"}
				${"has a Cyrillic label under a Latin TLD"}           | ${"приклад.com"}         | ${"xn--80aikifvh.com"}
				${"uses a Latin letter of no supported language (ı)"} | ${"gıthub.com"}          | ${"xn--gthub-n4a.com"}
				${"uses a Russian-only letter (ё)"}                   | ${"ёлка.рф"}             | ${"xn--80atc1g.xn--p1ai"}
				${"has a fake label decoding to ASCII only"}          | ${"paypal.evil.example"} | ${"xn--paypal-.evil.example"}
				${"has invalid punycode"}                             | ${"(not decodable)"}     | ${"xn--abc-9z9z9z9z9z9z9z9z9.de"}
				${"has one unsafe label next to a safe one"}          | ${"bücher.аpple.com"}    | ${"xn--bcher-kva.xn--pple-43d.com"}
			`("should return the hostname unchanged when it $reason", ({ hostname }) => {
				expect(safeDecodePunycodeHostname(hostname)).toBe(hostname);
			});
		});
	});

	describe("safeDecodePunycodeUrl", () => {
		describe("when the url has a decodable hostname", () => {
			it("should replace only the hostname", () => {
				const result = safeDecodePunycodeUrl("https://www.xn--schwierige-schler-g3b.net/sevo/");

				expect(result).toBe("https://www.schwierige-schüler.net/sevo/");
			});

			it("should keep user info, port, path, query and hash", () => {
				const result = safeDecodePunycodeUrl("https://user:secret@xn--bcher-kva.de:8080/sch%C3%BCler?page=1#top");

				expect(result).toBe("https://user:secret@bücher.de:8080/sch%C3%BCler?page=1#top");
			});
		});

		describe("when the hostname must not be decoded", () => {
			it("should return the url unchanged instead of the look-alike https://аррӏе.com/login", () => {
				const url = "https://xn--80ak6aa92e.com/login";

				expect(safeDecodePunycodeUrl(url)).toBe(url);
			});
		});

		describe("when the url has no punycode hostname", () => {
			it("should return the url unchanged", () => {
				const url = "https://www.zdf.de/die-maus";

				expect(safeDecodePunycodeUrl(url)).toBe(url);
			});
		});

		describe("when the url is invalid", () => {
			it.each(["", "not a url"])("should return %s unchanged", (url) => {
				expect(safeDecodePunycodeUrl(url)).toBe(url);
			});
		});
	});
});
