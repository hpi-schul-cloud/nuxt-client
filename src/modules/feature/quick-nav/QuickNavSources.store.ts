import { QuickNavEntry, QuickNavKind, QuickNavScope } from "./types";
import {
	CourseMetadataResponse,
	RoomArchivedItemResponse,
	RoomColor,
	RoomItemResponse,
	TaskResponse,
} from "@api-server";
import { useSchoolStore } from "@data-app";
import { useQuickNavDataStore } from "@data-quick-nav";
import { mdiAccountSupervisorCircleOutline, mdiFormatListChecks, mdiSchoolOutline } from "@icons/material";
import { defineStore } from "pinia";
import { computed } from "vue";

const isExpired = (course: CourseMetadataResponse): boolean =>
	course.untilDate !== undefined && new Date(course.untilDate) < new Date();

/** CSS hex colours, the only form course colours come in; anything else gets no tile */
const parseHex = (value: string): [number, number, number] | undefined => {
	const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(value.trim())?.[1];
	if (!hex) return undefined;

	const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex;
	return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as [number, number, number];
};

/** whether dark text reads better than white on this colour; course colours include some very light ones */
const isLightColor = ([red, green, blue]: [number, number, number]): boolean => {
	const [r, g, b] = [red, green, blue].map((channel) => {
		const value = channel / 255;
		return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;

	// contrast against white and against black, as WCAG measures it
	return (luminance + 0.05) / 0.05 > 1.05 / (luminance + 0.05);
};

const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter() : undefined;

/**
 * The first two characters as a reader counts them, so a flag or a family emoji stays whole, and
 * without a trailing space when the second one is a space ("A Kurs" → "A").
 */
const initialsOf = (value: string): string => {
	const text = value.trim();
	const characters = segmenter ? [...segmenter.segment(text)].map((part) => part.segment) : [...text];

	return characters.slice(0, 2).join("").trimEnd();
};

const ROOM_COLORS: string[] = Object.values(RoomColor);

/**
 * White letters like the tiles in the room overview, except on yellow, where white cannot be read
 * at all. The letters only repeat the title beside them, which carries the name for everyone.
 */
const LIGHT_ROOM_COLORS: string[] = [RoomColor.YELLOW];

/**
 * `ownSchoolId` is the user's school. A room from the archive list carries no school id, only the
 * school's name, and names are not unique, so such a room is never called external.
 */
const toRoomEntry = (room: RoomItemResponse, ownSchoolId: string | undefined): QuickNavEntry => {
	const initials = initialsOf(room.name);
	// a colour this client has no class for would leave white letters on nothing
	const hasTile = initials.length > 0 && ROOM_COLORS.includes(room.color);

	return {
		id: `room:${room.id}`,
		kind: QuickNavKind.ROOM,
		title: room.name,
		memberCount: room.totalMembers,
		icon: mdiAccountSupervisorCircleOutline,
		// the same letters and colour as on the room's tile in the room overview
		avatar: hasTile
			? { initials, colorClass: `room-color--${room.color}`, isLight: LIGHT_ROOM_COLORS.includes(room.color) }
			: undefined,
		// without the archive feature, archived rooms stay in the room list and only carry the date;
		// a restored room can come back with `null` there, so like the server only a date counts
		isArchived: !!room.archivedAt,
		// the same rule as the "extern" chip on the room's tile, but only when both schools are known
		isExternal: ownSchoolId !== undefined && room.schoolId !== ownSchoolId,
		to: `/rooms/${room.id}`,
	};
};

/**
 * The archive list has no colour, so the line shows the room icon instead of a tile. The room page
 * itself opens archived rooms too and says there that they are archived.
 *
 * Known limitation: the archive list has no school id either, only the school's name, which is not
 * unique. So an archived room of another school is not labelled external; `isExternal` stays unset
 * until the server sends the school id.
 */
const toArchivedRoomEntry = (room: RoomArchivedItemResponse): QuickNavEntry => ({
	id: `room:${room.id}`,
	kind: QuickNavKind.ROOM,
	title: room.name,
	memberCount: room.totalMembers,
	icon: mdiAccountSupervisorCircleOutline,
	isArchived: true,
	to: `/rooms/${room.id}`,
});

// course rooms share the /rooms/:id route; the client's RoomDetailsSwitch page picks the course view
const toCourseEntry = (course: CourseMetadataResponse): QuickNavEntry => {
	const rgb = parseHex(course.displayColor ?? "");
	const initials = initialsOf(course.shortTitle || course.title);

	return {
		id: `course:${course.id}`,
		kind: QuickNavKind.COURSE,
		title: course.title,
		icon: mdiSchoolOutline,
		avatar:
			rgb && initials.length > 0
				? { initials, color: course.displayColor.trim(), isLight: isLightColor(rgb) }
				: undefined,
		to: `/rooms/${course.id}`,
	};
};

// task details still live in the legacy client, so this is a full page load
const toTaskEntry = (task: TaskResponse): QuickNavEntry => ({
	id: `task:${task.id}`,
	kind: QuickNavKind.TASK,
	title: task.name,
	subtitle: task.courseName,
	dueDate: task.dueDate,
	// the same rule the task overview marks as "Abgelaufen"
	isOverdue: task.dueDate !== undefined && new Date(task.dueDate) < new Date() && !task.status.isFinished,
	icon: mdiFormatListChecks,
	href: `/homework/${task.id}`,
});

/**
 * The loaded rooms, courses and tasks as palette entries. Loading and keeping them is the data
 * module's job; this store only decides how they are shown.
 */
export const useQuickNavSourcesStore = defineStore("quickNavSources", () => {
	const dataStore = useQuickNavDataStore();

	const rooms = computed((): QuickNavEntry[] => {
		const ownSchoolId = useSchoolStore().schoolDetails?.id;
		const active = dataStore.rooms.map((room) => toRoomEntry(room, ownSchoolId));
		// a room archived or restored between the two requests would otherwise be listed twice
		const activeIds = new Set(active.map((room) => room.id));
		const archived = dataStore.archivedRooms.map(toArchivedRoomEntry).filter((room) => !activeIds.has(room.id));

		return [...active, ...archived];
	});

	const courses = computed(() => dataStore.courses.filter((course) => !isExpired(course)).map(toCourseEntry));
	const tasks = computed(() => dataStore.tasks.map(toTaskEntry));
	/** whether the user has tasks at all; without, the palette has no task category */
	const hasTasks = computed(() => dataStore.canLoadTasks);
	const isLoading = computed(() => dataStore.isLoading);
	/** which categories could not be loaded, so the palette can say what is missing */
	const failedScopes = computed((): QuickNavScope[] => dataStore.failedSources);

	const load = (): Promise<void> => dataStore.load();

	return { rooms, courses, tasks, hasTasks, isLoading, failedScopes, load };
});
