import { useQuickNavEntries } from "./QuickNavEntries.composable";
import { useQuickNavSourcesStore } from "./QuickNavSources.store";
import { QuickNavEntry, QuickNavGroup, QuickNavKind, QuickNavScope } from "./types";
import { useAppStore } from "@data-app";
import { mdiArrowRight, mdiPlus } from "@icons/material";
import { storeToRefs } from "pinia";
import { computed, ComputedRef, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

/** shared, so the topbar button, the ⌘K shortcut and the dialog all mean the same palette */
const isOpen = ref(false);

/** a character as it is compared, and where it stands in the original text, counted in characters */
type FoldedCharacter = { character: string; at: number };

/** a combining accent on its own, as in a decomposed "Mu\u0308ller"; it belongs to the letter before it */
const isCombiningDiacritic = (character: string): boolean =>
	/^\p{M}$/u.test(character) && /\p{Diacritic}/u.test(character);

/**
 * Folds character by character rather than over the whole string, and remembers for each folded
 * character where it came from. That is what lets the highlight point back at the original text:
 * "Raum" has to be able to mark "Räum" in "Räume", whether the "ä" is one character or two.
 */
const foldChars = (value: string): FoldedCharacter[] =>
	[...value].flatMap((character, at) => {
		if (isCombiningDiacritic(character)) return [];

		const folded = character
			.normalize("NFD")
			.replace(/\p{Diacritic}/gu, "")
			.toLowerCase();

		// ß and the like fold to something longer, and "^" to nothing; keep the character so the positions stay aligned
		return [{ character: folded.length === 1 ? folded : character.toLowerCase(), at }];
	});

/** where the query starts among the folded characters of the title */
const findMatch = (title: string, query: string) => {
	const characters = foldChars(title);
	const needle = foldChars(query).map(({ character }) => character);
	if (needle.length === 0) return undefined;

	// compared character by character, so an emoji (two code units) cannot shift the range
	for (let index = 0; index + needle.length <= characters.length; index += 1) {
		if (needle.every((character, offset) => characters[index + offset].character === character)) {
			return { characters, index, length: needle.length };
		}
	}

	return undefined;
};

/**
 * Where the query sits in the title, in characters of the title, or undefined when it is not in
 * there. Diacritics are ignored on both sides — "okosystem" finds "Ökosystem".
 */
export const matchRange = (title: string, query: string): [number, number] | undefined => {
	const match = findMatch(title, query);
	if (!match) return undefined;

	const { characters, index, length } = match;
	// up to the next compared character, so the accents of the last matched letter are marked with it
	const end = characters[index + length]?.at ?? [...title].length;

	return [characters[index].at, end];
};

/**
 * Same rule as the server's: nothing when the query does not occur, otherwise how good the hit is.
 * Keeping the two in step matters because the palette sorts server and local entries into one list.
 */
export const score = (title: string, query: string): number => {
	const match = findMatch(title, query);
	if (!match) return 0;

	const { characters, index } = match;
	if (index === 0) return 3;
	if (/[\s\-_/(]/.test(characters[index - 1].character)) return 2;

	return 1;
};

const isWholeTitle = (title: string, query: string): boolean => {
	const range = matchRange(title, query);
	return range !== undefined && range[0] === 0 && range[1] === [...title].length;
};

type Comparator = (a: QuickNavEntry, b: QuickNavEntry) => number;

/** the matches, best first; `tieBreak` orders the ones that match equally well, and everything when nothing is typed */
const byQuery = (entries: QuickNavEntry[], query: string, tieBreak: Comparator = () => 0): QuickNavEntry[] => {
	if (query.length === 0) return [...entries].sort(tieBreak);

	// typing a whole title means that one, before anything recent that merely starts the same way;
	// worked out once per entry, as the sort would otherwise fold the titles again for every comparison
	return entries
		.map((entry): [number, number, QuickNavEntry] => [
			score(entry.title, query),
			isWholeTitle(entry.title, query) ? 0 : 1,
			entry,
		])
		.filter(([hit]) => hit > 0)
		.sort(([a, aExact, first], [b, bExact, second]) => b - a || aExact - bExact || tieBreak(first, second))
		.map(([, , entry]) => entry);
};

const RESULTS_PER_GROUP = 5;
const RECENT_COUNT = 2;
const UPCOMING_COUNT = 3;
/** how far ahead "due soon" looks; further out is not soon */
const UPCOMING_DAYS = 14;
/** kept a little longer than shown, so a deleted room does not leave the group short */
const RECENT_MEMORY = 10;
/** the longest name the room form accepts */
const ROOM_NAME_MAX_LENGTH = 100;

/** what is worth coming back to; the pages are one click away in the sidebar anyway */
const REMEMBERED_KINDS = [QuickNavKind.ROOM, QuickNavKind.COURSE, QuickNavKind.TASK];

/** shared like `isOpen`, so every user of the composable sees the same history */
const recentIds = ref<string[]>([]);
let recentStorageKey: string | undefined;

// storage can be missing or full (private windows, strict settings); the history is a convenience
const readRecentIds = (key: string): string[] => {
	try {
		const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
		return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : [];
	} catch {
		return [];
	}
};

const writeRecentIds = (key: string, ids: string[]): void => {
	try {
		localStorage.setItem(key, JSON.stringify(ids));
	} catch {
		// nothing to do: the history simply is not kept
	}
};

/** shared like `isOpen`, so the trigger can open the dialog already narrowed to a category */
const scope = ref<QuickNavScope>();

/** the line that offers to create a room under the searched name */
export const CREATE_ROOM_NAMED_ID = "action:create-room-named";

export const useQuickNav = () => {
	const { t, locale } = useI18n();
	const { actionEntries, helpEntries } = useQuickNavEntries();
	const sourcesStore = useQuickNavSourcesStore();
	const { rooms, courses, tasks, hasTasks, isLoading, failedScopes } = storeToRefs(sourcesStore);

	const userId = useAppStore().user?.id;
	// per user, because school computers are shared
	const storageKey = userId ? `quickNav.recent.${userId}` : undefined;
	if (storageKey !== recentStorageKey) {
		recentStorageKey = storageKey;
		recentIds.value = storageKey ? readRecentIds(storageKey) : [];
	}

	const query = ref("");
	const selectedId = ref<string | undefined>(undefined);

	const trimmedQuery = computed(() => query.value.trim());

	// "5a" before "10a", and "Ärzte" next to "Arzt", as people sort names themselves
	const collator = computed(() => new Intl.Collator(locale.value, { numeric: true, sensitivity: "base" }));
	/**
	 * Among equally good matches, archived rooms come last, since people look for the rooms they work
	 * in; then what was opened recently comes first, then the rest by name.
	 */
	const tieBreak: Comparator = (a, b) => {
		const archived = (entry: QuickNavEntry) => (entry.isArchived ? 1 : 0);
		const recency = (entry: QuickNavEntry) => {
			const index = recentIds.value.indexOf(entry.id);
			return index === -1 ? recentIds.value.length : index;
		};
		return archived(a) - archived(b) || recency(a) - recency(b) || collator.value.compare(a.title, b.title);
	};
	const rank = (entries: QuickNavEntry[], q: string) => byQuery(entries, q, tieBreak);

	// a hundred rooms named after subjects and classes need a second line to tell them apart
	const roomsWithMembers = computed(() =>
		rooms.value.map((room) =>
			room.memberCount === undefined
				? room
				: { ...room, subtitle: `${room.memberCount} ${t("common.words.member", room.memberCount)}` }
		)
	);

	const categories = computed(() =>
		[
			{ scope: "rooms" as const, label: t("common.labels.room", 2), entries: roomsWithMembers.value },
			{ scope: "courses" as const, label: t("feature.quickNav.group.courses"), entries: courses.value },
			{ scope: "tasks" as const, label: t("feature.quickNav.group.tasks"), entries: tasks.value },
		].filter((category) => category.scope !== "tasks" || hasTasks.value)
	);
	const activeCategory = computed(() => categories.value.find((category) => category.scope === scope.value));

	/**
	 * How many entries of each category match the query, before any group is cut short. Counted once
	 * per query and without sorting: the filter chips ask for it on every render, i.e. on every arrow key.
	 */
	const matchCounts = computed(() => {
		const q = trimmedQuery.value;
		return new Map(
			categories.value.map((category) => [
				category.scope,
				category.entries.filter((entry) => q.length === 0 || score(entry.title, q) > 0).length,
			])
		);
	});
	const countIn = (value: QuickNavScope): number => matchCounts.value.get(value) ?? 0;

	const recentEntries = computed(() => {
		// rooms, courses and tasks share this group, so courses and tasks say what they are; a room
		// already does, with its tile and its members, and most lines here are rooms
		const kindLabel: Partial<Record<QuickNavKind, string>> = {
			[QuickNavKind.COURSE]: t("common.labels.course"),
			[QuickNavKind.TASK]: t("common.words.task"),
		};
		const known = new Map<string, QuickNavEntry>(
			[...roomsWithMembers.value, ...courses.value, ...tasks.value].map((entry) => [
				entry.id,
				{ ...entry, subtitle: [kindLabel[entry.kind], entry.subtitle].filter(Boolean).join(" · ") },
			])
		);
		return recentIds.value
			.map((id) => known.get(id))
			.filter((entry): entry is QuickNavEntry => entry !== undefined)
			.slice(0, RECENT_COUNT);
	});

	const dueDateFormat = computed(
		() => new Intl.DateTimeFormat(locale.value, { weekday: "short", day: "2-digit", month: "2-digit" })
	);

	/** the next few tasks with a deadline; something to do even before anything has been opened */
	const upcomingEntries = computed(() => {
		const now = Date.now();
		const horizon = now + UPCOMING_DAYS * 24 * 60 * 60 * 1000;
		// a task that is already in "recently opened" would be listed twice, and the arrow keys need unique lines
		const recent = new Set(recentEntries.value.map((entry) => entry.id));

		return tasks.value
			.filter((task) => {
				const due = task.dueDate ? new Date(task.dueDate).getTime() : NaN;
				return due >= now && due <= horizon && !recent.has(task.id);
			})
			.sort((a, b) => new Date(a.dueDate as string).getTime() - new Date(b.dueDate as string).getTime())
			.slice(0, UPCOMING_COUNT)
			.map((task) => ({
				...task,
				subtitle: [
					task.subtitle,
					t("feature.quickNav.dueOn", { date: dueDateFormat.value.format(new Date(task.dueDate as string)) }),
				]
					.filter(Boolean)
					.join(" · "),
			}));
	});

	// a search for a room that does not exist yet is often the moment someone wants to create it
	const createRoomEntry = computed((): QuickNavEntry | undefined => {
		// cut like the form's maxlength, in code units, but not through the middle of an emoji
		const name = trimmedQuery.value.slice(0, ROOM_NAME_MAX_LENGTH).replace(/[\uD800-\uDBFF]$/, "");
		const mayCreateRoom = actionEntries.value.some((entry) => entry.id === "action:create-room");
		// an archived room of that name is no reason not to start a new one, e.g. for the next school year
		const exists = rooms.value.some((room) => !room.isArchived && isWholeTitle(room.title, name));
		if (!name || !mayCreateRoom || exists) return undefined;

		return {
			id: CREATE_ROOM_NAMED_ID,
			kind: QuickNavKind.ACTION,
			title: t("feature.quickNav.createRoomNamed", { name }),
			icon: mdiPlus,
			to: `/rooms/new?name=${encodeURIComponent(name)}`,
		};
	});

	/** a group cut short ends in a line that opens its category, so nothing is hidden without a way to it */
	const showAllEntry = (value: QuickNavScope, label: string, count: number): QuickNavEntry => ({
		id: `show-all:${value}`,
		kind: QuickNavKind.SHOW_ALL,
		title: t("feature.quickNav.showAll", { count, category: label }),
		icon: mdiArrowRight,
		showsAll: value,
	});

	const searchGroups = computed((): QuickNavGroup[] => {
		const q = trimmedQuery.value;
		const topMatches = (entries: QuickNavEntry[]) => rank(entries, q).slice(0, RESULTS_PER_GROUP);

		const categoryGroups = categories.value.map((category) => {
			const matches = rank(category.entries, q);
			// a line that opens the category only pays off when it saves more than one line
			const fitsWhole = matches.length <= RESULTS_PER_GROUP + 1;
			const entries = fitsWhole ? matches : matches.slice(0, RESULTS_PER_GROUP);
			if (!fitsWhole) {
				entries.push(showAllEntry(category.scope, category.label, matches.length));
			}
			return { label: category.label, entries };
		});

		return [
			...categoryGroups,
			{
				label: t("feature.quickNav.group.actions"),
				entries: [...topMatches(actionEntries.value), ...(createRoomEntry.value ? [createRoomEntry.value] : [])],
			},
			{ label: t("global.sidebar.item.helpArea"), entries: topMatches(helpEntries.value) },
		].filter((group) => group.entries.length > 0);
	});

	const actionsGroup = computed((): QuickNavGroup => ({
		label: t("feature.quickNav.group.actions"),
		entries: actionEntries.value,
	}));

	const groups: ComputedRef<QuickNavGroup[]> = computed(() => {
		const q = trimmedQuery.value;

		if (activeCategory.value) {
			return [{ label: activeCategory.value.label, entries: rank(activeCategory.value.entries, q) }].filter(
				(group) => group.entries.length > 0
			);
		}

		if (q.length === 0) {
			return [
				{ label: t("feature.quickNav.group.recent"), entries: recentEntries.value, isRecent: true },
				{ label: t("feature.quickNav.group.upcoming"), entries: upcomingEntries.value },
				// the help pages are found by typing, so the overview stays with what is used every day
				actionsGroup.value,
			].filter((group) => group.entries.length > 0);
		}

		return searchGroups.value;
	});

	/** the lines that stand for something found, not the ones that open a category or create a room */
	const isFound = (entry: QuickNavEntry) =>
		entry.kind !== QuickNavKind.SHOW_ALL && entry.id !== createRoomEntry.value?.id;

	/** found entries on screen, against everything that matches; they differ when groups are cut short */
	const resultCount = computed(() => groups.value.flatMap((group) => group.entries).filter(isFound).length);
	const matchCount = computed(() => {
		const q = trimmedQuery.value;
		if (activeCategory.value) return rank(activeCategory.value.entries, q).length;

		return [actionEntries.value, helpEntries.value, ...categories.value.map((c) => c.entries)]
			.map((entries) => byQuery(entries, q).length)
			.reduce((sum, count) => sum + count, 0);
	});

	/** whether leaving the category would show anything, so an empty category can point there honestly */
	const hasResultsOutsideScope = computed(
		() => scope.value !== undefined && searchGroups.value.some((group) => group.entries.some(isFound))
	);

	const failedCategories = computed(() =>
		categories.value.filter((category) => failedScopes.value.includes(category.scope)).map((c) => c.label)
	);

	/** names what can be found, so nobody expects the content of a room or a course to be searched */
	const placeholder = computed(() => t(`feature.quickNav.placeholder.${scope.value ?? "all"}`));
	/** what the search does not reach, for what is being searched right now */
	const contentHint = computed(() => t(`feature.quickNav.contentNotSearched.${scope.value ?? "all"}`));

	const isOverview = computed(() => trimmedQuery.value.length === 0 && !scope.value);

	/** top to bottom, which is the order the arrow keys walk */
	const flatEntries: ComputedRef<QuickNavEntry[]> = computed(() => groups.value.flatMap((group) => group.entries));

	const selectedEntry = computed(
		() => flatEntries.value.find((entry) => entry.id === selectedId.value) ?? flatEntries.value[0]
	);

	const moveSelection = (offset: number): void => {
		const entries = flatEntries.value;
		if (entries.length === 0) return;

		const current = entries.findIndex((entry) => entry.id === selectedEntry.value?.id);
		const next = (current + offset + entries.length) % entries.length;
		selectedId.value = entries[next].id;
	};

	const select = (id: string): void => {
		selectedId.value = id;
	};

	/** puts an opened room, course or task at the top of "recently opened" */
	const remember = (entry: QuickNavEntry): void => {
		if (!REMEMBERED_KINDS.includes(entry.kind)) return;

		recentIds.value = [entry.id, ...recentIds.value.filter((id) => id !== entry.id)].slice(0, RECENT_MEMORY);
		if (storageKey) writeRecentIds(storageKey, recentIds.value);
	};

	/** forgets everything opened so far, on this computer, for this user */
	const clearRecent = (): void => {
		recentIds.value = [];
		if (storageKey) writeRecentIds(storageKey, []);
	};

	/** opens the palette, optionally already narrowed to one category */
	const open = (initialScope?: QuickNavScope): void => {
		scope.value = initialScope;
		isOpen.value = true;
		void sourcesStore.load();
	};

	const close = (): void => {
		isOpen.value = false;
		query.value = "";
		scope.value = undefined;
		selectedId.value = undefined;
	};

	const toggle = (initialScope?: QuickNavScope): void => {
		if (isOpen.value) {
			close();
		} else {
			open(initialScope);
		}
	};

	watch([trimmedQuery, scope], () => {
		// a new query invalidates the old selection, so the first hit is highlighted again
		selectedId.value = undefined;
	});

	return {
		isOpen,
		query,
		trimmedQuery,
		scope,
		categories,
		activeCategory,
		countIn,
		retry: sourcesStore.load,
		groups,
		isFirstRun: computed(() => isOverview.value && recentEntries.value.length === 0),
		flatEntries,
		selectedEntry,
		resultCount,
		matchCount,
		hasResultsOutsideScope,
		failedCategories,
		placeholder,
		contentHint,
		isLoading,
		hasFailed: computed(() => failedScopes.value.length > 0),
		failedScopes,
		moveSelection,
		select,
		remember,
		clearRecent,
		open,
		close,
		toggle,
	};
};
