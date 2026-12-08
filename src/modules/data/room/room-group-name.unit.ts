import { countRoomGroupNameLength, RoomGroupNameValidationResult, validateRoomGroupName } from "./room-group-name";

describe("room-group-name", () => {
	describe("validateRoomGroupName (shared contract fixtures)", () => {
		const existing = [{ id: "group-informatik", name: "Informatik" }];

		const cases: { input: string; expected: RoomGroupNameValidationResult }[] = [
			{ input: "Informatik", expected: { valid: true, normalized: "Informatik" } },
			{ input: "  Deutsch  ", expected: { valid: true, normalized: "Deutsch" } },
			{ input: "Mathe  6a", expected: { valid: true, normalized: "Mathe  6a" } },
			{ input: "Café", expected: { valid: true, normalized: "Café" } },
			{ input: "", expected: { valid: false, reason: "REQUIRED" } },
			{ input: "   \t ", expected: { valid: false, reason: "REQUIRED" } },
			{ input: "a".repeat(100), expected: { valid: true, normalized: "a".repeat(100) } },
			{ input: "a".repeat(101), expected: { valid: false, reason: "TOO_LONG" } },
			{ input: "😀".repeat(100), expected: { valid: true, normalized: "😀".repeat(100) } },
			{ input: "😀".repeat(101), expected: { valid: false, reason: "TOO_LONG" } },
			{ input: "Mathe\n6a", expected: { valid: false, reason: "INVALID_CHARACTERS" } },
			{ input: "Mathe\u0000", expected: { valid: false, reason: "INVALID_CHARACTERS" } },
			{ input: "informatik", expected: { valid: false, reason: "DUPLICATE" } },
			{ input: " INFORMATIK ", expected: { valid: false, reason: "DUPLICATE" } },
		];

		it.each(cases)("validates $input", ({ input, expected }) => {
			expect(validateRoomGroupName(input, input === "Informatik" ? [] : existing)).toEqual(expected);
		});

		it("accepts the precomposed form of Café with a length of 4", () => {
			expect(validateRoomGroupName("Café")).toEqual({ valid: true, normalized: "Café" });
			expect(countRoomGroupNameLength("Café")).toBe(4);
		});

		it("allows renaming a group to a different case of its own name", () => {
			expect(validateRoomGroupName("informatik", existing, "group-informatik")).toEqual({
				valid: true,
				normalized: "informatik",
			});
		});

		it("rejects line and paragraph separators", () => {
			expect(validateRoomGroupName("a b")).toEqual({ valid: false, reason: "INVALID_CHARACTERS" });
			expect(validateRoomGroupName("a b")).toEqual({ valid: false, reason: "INVALID_CHARACTERS" });
		});
	});

	describe("validateRoomGroupName (invisible and script characters)", () => {
		it.each([
			["umlauts", "Größe Übungen"],
			["Ukrainian", "Українська мова"],
			["Arabic", "اللغة العربية"],
			["a ZWJ emoji sequence", "Familie 👨\u200D👩\u200D👧"],
			["a zero-width non-joiner", "Auf\u200Clage"],
			["a soft hyphen", "Infor\u00ADmatik"],
		])("accepts %s and keeps the name as it is", (_, name) => {
			expect(validateRoomGroupName(name)).toEqual({ valid: true, normalized: name });
		});

		it.each([
			["zero-width spaces", "\u200B\u200B"],
			["a soft hyphen", "\u00AD"],
			["a combining mark", "\u0301"],
			["bidi controls and spaces", " \u202E \u2066 "],
			["a zero-width joiner between spaces", " \u200D "],
			["a Hangul filler", "\u3164"],
			["Hangul fillers and a braille blank", "\u115F\u1160 \uFFA0\u2800"],
		])("requires a visible character: only %s", (_, name) => {
			expect(validateRoomGroupName(name)).toEqual({ valid: false, reason: "REQUIRED" });
		});

		it("strips bidi override characters instead of rejecting them", () => {
			expect(validateRoomGroupName("\u202EMathe\u202C")).toEqual({ valid: true, normalized: "Mathe" });
			expect(validateRoomGroupName("\u2067Deutsch\u2069 ")).toEqual({ valid: true, normalized: "Deutsch" });
		});

		it("counts the length after stripping bidi controls", () => {
			const name = "\u202E" + "a".repeat(100) + "\u202C";

			expect(validateRoomGroupName(name)).toEqual({ valid: true, normalized: "a".repeat(100) });
			expect(countRoomGroupNameLength(name)).toBe(100);
		});

		it("trims format characters at the ends of a name", () => {
			expect(validateRoomGroupName("\u200B Mathe")).toEqual({ valid: true, normalized: "Mathe" });
			expect(validateRoomGroupName("Mathe \u2060\u00AD")).toEqual({ valid: true, normalized: "Mathe" });
		});

		it("treats names differing only in runs of white space as duplicates", () => {
			const existing = [{ id: "group-mathe", name: "Mathe 6a" }];

			expect(validateRoomGroupName("Mathe  6a", existing)).toEqual({ valid: false, reason: "DUPLICATE" });
			expect(validateRoomGroupName("Mathe \u200B 6a", existing)).toEqual({ valid: false, reason: "DUPLICATE" });
		});

		it("treats names differing only in format characters as duplicates", () => {
			const existing = [{ id: "group-mathe", name: "Mathe" }];

			expect(validateRoomGroupName("Mathe\u200B", existing)).toEqual({ valid: false, reason: "DUPLICATE" });
			expect(validateRoomGroupName("ma\u00ADthe", existing)).toEqual({ valid: false, reason: "DUPLICATE" });
			expect(validateRoomGroupName("Mathe", [{ id: "group-x", name: "MA\u200DTHE" }])).toEqual({
				valid: false,
				reason: "DUPLICATE",
			});
		});
	});

	describe("countRoomGroupNameLength", () => {
		it("counts code points of the normalized name", () => {
			expect(countRoomGroupNameLength("  😀😀 ")).toBe(2);
		});
	});
});
