export const ROOM_GROUP_NAME_MAX_LENGTH = 100;

/** LIMIT is not a property of the name but of creating one more group; it is shown like a name error. */
export type RoomGroupNameErrorReason = "REQUIRED" | "TOO_LONG" | "INVALID_CHARACTERS" | "DUPLICATE" | "LIMIT";

export type RoomGroupNameValidationResult =
	{ valid: true; normalized: string } | { valid: false; reason: RoomGroupNameErrorReason };

type ExistingGroup = { id: string; name: string };

const INVALID_CHARACTER_PATTERN = /[\p{Cc}\p{Zl}\p{Zp}]/u;
// Bidi embedding, override and isolate controls: stripped, not rejected.
const BIDI_CONTROL_PATTERN = /[\u202A-\u202E\u2066-\u2069]/gu;
// Format characters are kept inside a name but trimmed at its ends like white space.
const EDGE_WHITESPACE_PATTERN = /^[\s\p{Cf}]+|[\s\p{Cf}]+$/gu;
// Format characters, combining marks, white space, Hangul fillers and the braille blank alone do not make a visible name.
const INVISIBLE_PATTERN = /[\p{Cf}\p{M}\s\u115F\u1160\u3164\uFFA0\u2800]/gu;
const FORMAT_CHARACTER_PATTERN = /\p{Cf}/gu;

export const normalizeRoomGroupName = (raw: string) =>
	raw.normalize("NFC").replace(BIDI_CONTROL_PATTERN, "").replace(EDGE_WHITESPACE_PATTERN, "");

// Names that look the same are duplicates: case, format characters and runs of white space are ignored.
const toComparableName = (name: string) =>
	normalizeRoomGroupName(name).replace(FORMAT_CHARACTER_PATTERN, "").replace(/\s+/gu, " ").trim().toLowerCase();

export const countRoomGroupNameLength = (raw: string) => [...normalizeRoomGroupName(raw)].length;

/**
 * Mirrors the server policy (SVSDEV-1 API contract). The server stays authoritative.
 * Other format characters (ZWJ, ZWNJ, zero-width space, soft hyphen) are kept in the normalized name.
 */
export const validateRoomGroupName = (
	raw: string,
	existingGroups: ExistingGroup[] = [],
	ownGroupId?: string
): RoomGroupNameValidationResult => {
	const normalized = normalizeRoomGroupName(raw);

	if (normalized.replace(INVISIBLE_PATTERN, "").length === 0) {
		return { valid: false, reason: "REQUIRED" };
	}
	if (INVALID_CHARACTER_PATTERN.test(normalized)) {
		return { valid: false, reason: "INVALID_CHARACTERS" };
	}
	if ([...normalized].length > ROOM_GROUP_NAME_MAX_LENGTH) {
		return { valid: false, reason: "TOO_LONG" };
	}

	const comparable = toComparableName(normalized);
	const isDuplicate = existingGroups.some(
		(group) => group.id !== ownGroupId && toComparableName(group.name) === comparable
	);
	if (isDuplicate) {
		return { valid: false, reason: "DUPLICATE" };
	}

	return { valid: true, normalized };
};
