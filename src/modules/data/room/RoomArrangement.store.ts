import { useRoomStore } from "./room.store";
import { applyRoomsMove, findRoomSection, getRestorePlacements, RoomPlacement } from "./room-arrangement-undo";
import { RoomGroupNameErrorReason } from "./room-group-name";
import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { useI18nGlobal } from "@/plugins/i18n";
import { HttpStatusCode } from "@/types/enum/http-status-code.enum";
import { RoomItem } from "@/types/room/Room";
import { $axios, mapAxiosErrorToResponseError } from "@/utils/api";
import {
	Configuration,
	RoomArrangementApiFactory,
	RoomArrangementResponse,
	RoomGroupCreatedResponse,
	UpdateRoomArrangementPreferencesBodyParams,
} from "@api-server";
import { notifyError, useAppStore } from "@data-app";
import { AxiosPromise, isAxiosError } from "axios";
import { cloneDeep } from "lodash-es";
import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
import { z } from "zod";

export type RoomArrangement = RoomArrangementResponse;

export type RoomMoveCommand = {
	roomId: string;
	sourceGroupId: string | null;
	targetGroupId: string | null;
	beforeRoomId: string | null;
};

export type RoomGroupView = {
	id: string;
	name: string;
	collapsed: boolean;
	rooms: RoomItem[];
};

export type RoomArrangementView = {
	ungrouped: RoomItem[];
	groups: RoomGroupView[];
};

export type RoomArrangementLoadStatus = "idle" | "loading" | "loaded" | "error";

export type RoomArrangementMutationKind =
	| "createGroup"
	| "renameGroup"
	| "collapseGroup"
	| "collapseAllGroups"
	| "deleteGroup"
	| "reorderGroups"
	| "moveRoom"
	| "moveRooms"
	| "updatePreferences";

/** What the last undoable change did; targetName null means the ungrouped section. */
export type RoomArrangementUndoDescription =
	| { kind: "moveRoom"; roomName: string; targetName: string | null; targetCollapsed: boolean; reordered: boolean }
	| { kind: "moveRooms"; count: number; targetName: string | null; targetCollapsed: boolean }
	| { kind: "deleteGroup"; groupName: string; roomCount: number }
	/** groupId null: the section of the ungrouped rooms was moved. */
	| { kind: "reorderGroups"; groupId: string | null; groupName: string | null };

type UndoRestore =
	| { type: "restoreRooms"; placements: RoomPlacement[] }
	| {
			type: "restoreGroup";
			name: string;
			collapsed: boolean;
			index: number;
			roomIds: string[];
			ungroupedIndex?: number;
	  }
	| { type: "restoreGroupOrder"; groupIds: string[]; ungroupedIndex?: number };

type UndoAction = { id: number; revision: number; description: RoomArrangementUndoDescription } & UndoRestore;

/** true: restored; "limit": a deleted group cannot be created again; false: failed, the arrangement needs a reload. */
type UndoRestoreOutcome = boolean | "limit";

type MutationOptions = {
	/** Step of an undo sequence: no notifications and no refetch, the sequence handles failures itself. */
	undoStep?: boolean;
};

type InternalMutationOptions = MutationOptions & {
	/** Changes nothing an undo restores (collapse state, hints): an offered undo stays valid. */
	keepsUndo?: boolean;
	/** Runs right after a successful response, before collapse toggles queued meanwhile are sent. */
	onSuccess?: (arrangement: RoomArrangement, base: RoomArrangement) => void;
};

export type RoomArrangementMutationResult =
	| { success: true; arrangement: RoomArrangement; createdGroupId?: string }
	| { success: false; failure: "busy" | "stale" | "rejected" | "uncertain" }
	| { success: false; failure: "name"; nameError: RoomGroupNameErrorReason };

/** Mirrors the server limit; the server stays authoritative. */
export const MAX_ROOM_GROUPS = 100;

const ROOM_GROUP_NAME_INVALID = "ROOM_GROUP_NAME_INVALID";
const ROOM_GROUP_NAME_DUPLICATE = "ROOM_GROUP_NAME_DUPLICATE";
const ROOM_GROUP_LIMIT_REACHED = "ROOM_GROUP_LIMIT_REACHED";

const nameInvalidDetailsSchema = z.object({
	details: z.object({ reason: z.enum(["REQUIRED", "TOO_LONG", "INVALID_CHARACTERS"]) }),
});

const getNameError = (error: unknown): RoomGroupNameErrorReason | undefined => {
	if (!isAxiosError(error) || !error.response) return undefined;

	const { type } = mapAxiosErrorToResponseError(error);
	if (type === ROOM_GROUP_NAME_DUPLICATE) return "DUPLICATE";
	if (type === ROOM_GROUP_LIMIT_REACHED) return "LIMIT";
	if (type !== ROOM_GROUP_NAME_INVALID) return undefined;

	const parsed = nameInvalidDetailsSchema.safeParse(error.response.data);
	return parsed.success ? parsed.data.details.reason : undefined;
};

const getStatus = (error: unknown) => {
	if (!isAxiosError(error) || !error.response) return undefined;
	return error.response.status || mapAxiosErrorToResponseError(error).code;
};

// The arrangement was changed elsewhere: the request was rejected, the saved state is known to the server only.
const isConflict = (error: unknown) => getStatus(error) === HttpStatusCode.Conflict;

// A request without response (network error, timeout), a server error or an unusable response: saved or not is unknown.
const isOutcomeUnknown = (error: unknown) => {
	const status = getStatus(error);
	return status === undefined || status >= HttpStatusCode.InternalServerError;
};

// Both cases are reported as "uncertain" and lead to a refetch.
const isOutcomeUncertain = (error: unknown) => isConflict(error) || isOutcomeUnknown(error);

// Preferences that change nothing an undo restores.
const UNDO_NEUTRAL_PREFERENCES = new Set(["ungroupedCollapsed", "groupingHintDismissed"]);

const toSnapshot = (response: RoomArrangementResponse): RoomArrangement => ({
	revision: response.revision,
	ungroupedCollapsed: response.ungroupedCollapsed,
	ungroupedIndex: response.ungroupedIndex,
	ungroupedRoomIds: [...response.ungroupedRoomIds],
	groups: response.groups.map((group) => ({ ...group, roomIds: [...group.roomIds] })),
	confirmGroupDeletion: response.confirmGroupDeletion,
	groupingHintDismissed: response.groupingHintDismissed,
});

const getSectionRoomIds = (arrangement: RoomArrangement, groupId: string | null) =>
	groupId === null ? arrangement.ungroupedRoomIds : arrangement.groups.find((group) => group.id === groupId)?.roomIds;

export const applyRoomMove = (arrangement: RoomArrangement, command: RoomMoveCommand) => {
	const source = getSectionRoomIds(arrangement, command.sourceGroupId);
	const target = getSectionRoomIds(arrangement, command.targetGroupId);
	if (!source || !target) return;

	const sourceIndex = source.indexOf(command.roomId);
	if (sourceIndex >= 0) source.splice(sourceIndex, 1);

	const anchorIndex = command.beforeRoomId === null ? -1 : target.indexOf(command.beforeRoomId);
	if (anchorIndex < 0) {
		target.push(command.roomId);
	} else {
		target.splice(anchorIndex, 0, command.roomId);
	}
};

export const ROOM_ARRANGEMENT_REQUEST_TIMEOUT_MS = 20000;

export const useRoomArrangementStore = defineStore("room-arrangement-store", () => {
	const { t } = useI18nGlobal();
	// A hanging request must not block editing forever: a timeout is an unknown outcome and leads to a refetch.
	const arrangementApi = RoomArrangementApiFactory(
		new Configuration({ baseOptions: { timeout: ROOM_ARRANGEMENT_REQUEST_TIMEOUT_MS } }),
		"/v3",
		$axios
	);
	const roomStore = useRoomStore();
	const appStore = useAppStore();

	const { execute: executeLoad } = useSafeAxiosTask();
	const { execute: executeMutation } = useSafeAxiosTask();

	const confirmed = ref<RoomArrangement | null>(null);
	const working = ref<RoomArrangement | null>(null);
	const arrangementStatus = ref<RoomArrangementLoadStatus>("idle");
	const roomsStatus = ref<RoomArrangementLoadStatus>("idle");
	const pendingMutation = ref<RoomArrangementMutationKind | null>(null);
	const undoAction = ref<UndoAction | null>(null);
	const isUndoing = ref(false);

	// Collapse toggles made while another change is saved: shown at once, persisted afterwards.
	const queuedCollapse = new Map<string, boolean>();
	let undoActionId = 0;
	// Error of the last mutation request, so a failed undo sequence can tell a conflict from an unknown outcome.
	let lastMutationError: Error | undefined;

	// Incremented on reset: responses of requests started before are ignored.
	let epoch = 0;
	let latestLoadId = 0;

	const isLoading = computed(() => arrangementStatus.value === "loading" || roomsStatus.value === "loading");
	const isInitialLoading = computed(
		() => confirmed.value === null && (isLoading.value || arrangementStatus.value === "idle")
	);
	const hasLoadError = computed(() => arrangementStatus.value === "error" || roomsStatus.value === "error");
	const isReady = computed(
		() => arrangementStatus.value === "loaded" && roomsStatus.value === "loaded" && working.value !== null
	);
	const isMutating = computed(() => pendingMutation.value !== null);
	const canEdit = computed(() => isReady.value && !isMutating.value && !isUndoing.value);

	const confirmGroupDeletion = computed(() => confirmed.value?.confirmGroupDeletion ?? true);
	const groups = computed(() => working.value?.groups ?? []);

	/** Position of the ungrouped section among the groups, as shown. */
	const ungroupedIndex = computed(() => Math.max(0, Math.min(working.value?.ungroupedIndex ?? 0, groups.value.length)));
	const ungroupedCollapsed = computed(() => working.value?.ungroupedCollapsed ?? false);

	/** All sections in page order: group ids and null for the ungrouped section, which is always included. */
	const sectionOrder = computed<(string | null)[]>(() => {
		if (!working.value) return [];
		const order: (string | null)[] = groups.value.map((group) => group.id);
		order.splice(ungroupedIndex.value, 0, null);
		return order;
	});

	const roomsById = computed(() => new Map(roomStore.rooms.map((room) => [room.id, room])));

	const arrangedRoomIds = computed(() => {
		const arrangement = working.value;
		if (!arrangement) return [];
		return [...arrangement.ungroupedRoomIds, ...arrangement.groups.flatMap((group) => group.roomIds)];
	});

	// Rooms waiting for their deletion are hidden from the room list, but not unknown.
	const unknownRoomIds = computed(() =>
		arrangedRoomIds.value.filter((id) => !roomsById.value.has(id) && !roomStore.pendingDeletionIds.has(id))
	);

	const view = computed<RoomArrangementView | undefined>(() => {
		const arrangement = working.value;
		if (!arrangement) return undefined;

		const resolve = (ids: string[]) =>
			ids.map((id) => roomsById.value.get(id)).filter((room): room is RoomItem => room !== undefined);

		const placed = new Set(arrangedRoomIds.value);
		const notArranged = roomStore.rooms.filter((room) => !placed.has(room.id));

		return {
			ungrouped: [...resolve(arrangement.ungroupedRoomIds), ...notArranged],
			groups: arrangement.groups.map((group) => ({
				id: group.id,
				name: group.name,
				collapsed: group.collapsed,
				rooms: resolve(group.roomIds),
			})),
		};
	});

	const isEmpty = computed(() => {
		const current = view.value;
		return current !== undefined && current.ungrouped.length === 0 && current.groups.length === 0;
	});

	const withQueuedCollapse = (arrangement: RoomArrangement) => {
		const result = cloneDeep(arrangement);
		queuedCollapse.forEach((collapsed, groupId) => {
			const group = result.groups.find((g) => g.id === groupId);
			if (group) group.collapsed = collapsed;
			if (groupId === "ungrouped") result.ungroupedCollapsed = collapsed;
		});
		return result;
	};

	const applyConfirmed = (arrangement: RoomArrangement) => {
		confirmed.value = arrangement;
		if (!isMutating.value) {
			working.value = withQueuedCollapse(arrangement);
		}
	};

	const fetchArrangement = async (silent: boolean) => {
		const { success, result } = await executeLoad(
			async () => toSnapshot((await arrangementApi.roomArrangementControllerGetArrangement()).data),
			silent ? undefined : t("common.notifications.errors.notLoaded", { type: t("pages.rooms.groups.label", 2) }, 2)
		);
		return success ? result : undefined;
	};

	/**
	 * Loads GET /rooms and the arrangement together; editing is only possible when both succeeded.
	 * silent: failures are not notified, for pages that only show the arrangement as additional information.
	 */
	const loadOverview = async (
		options: { reconcileUnknownRooms?: boolean; silent?: boolean } = {}
	): Promise<boolean> => {
		const { reconcileUnknownRooms = true, silent = false } = options;
		const loadId = ++latestLoadId;
		const requestEpoch = epoch;

		// A refresh keeps the loaded state, so editing and undo stay possible meanwhile; the revision decides whether its
		// result is applied.
		if (!isReady.value) {
			arrangementStatus.value = "loading";
			roomsStatus.value = "loading";
		}

		const [roomsLoaded, arrangement] = await Promise.all([
			silent ? roomStore.fetchRooms({ silent }) : roomStore.fetchRooms(),
			fetchArrangement(silent),
		]);

		if (loadId !== latestLoadId || requestEpoch !== epoch) return false;

		roomsStatus.value = roomsLoaded ? "loaded" : "error";
		if (arrangement === undefined) {
			arrangementStatus.value = "error";
			return false;
		}

		const isOutdated = confirmed.value !== null && arrangement.revision < confirmed.value.revision;
		if (!isOutdated) {
			applyConfirmed(arrangement);
		}
		arrangementStatus.value = "loaded";

		if (!roomsLoaded) return false;

		if (reconcileUnknownRooms && unknownRoomIds.value.length > 0) {
			return loadOverview({ reconcileUnknownRooms: false, silent });
		}

		return true;
	};

	const runMutation = async <T extends RoomArrangementResponse>(
		kind: RoomArrangementMutationKind,
		request: (expectedRevision: number) => AxiosPromise<T>,
		errorMessage: string,
		applyOptimistic?: (draft: RoomArrangement) => void,
		getCreatedGroupId?: (data: T) => string,
		options: InternalMutationOptions = {}
	): Promise<RoomArrangementMutationResult> => {
		const base = confirmed.value;
		const isAllowed = isReady.value && !isMutating.value && (!isUndoing.value || options.undoStep === true);
		if (base === null || !isAllowed) {
			return { success: false, failure: "busy" };
		}

		const requestEpoch = epoch;
		pendingMutation.value = kind;

		if (applyOptimistic) {
			const draft = withQueuedCollapse(base);
			applyOptimistic(draft);
			working.value = draft;
		}

		// Mapping inside the task: an unusable success response counts as an unknown outcome.
		const send = async () => {
			const response = await request(base.revision);
			return { arrangement: toSnapshot(response.data), createdGroupId: getCreatedGroupId?.(response.data) };
		};
		const { success, result, error } = await executeMutation(send, errorMessage, {
			skipErrorNotification: (err) =>
				options.undoStep === true || getNameError(err) !== undefined || isOutcomeUncertain(err),
		});

		if (requestEpoch !== epoch) {
			return { success: false, failure: "stale" };
		}

		pendingMutation.value = null;
		lastMutationError = success ? undefined : error;

		// The undo bookkeeping comes before the new revision is confirmed: watchers of isUndoOffered must never see
		// the offer end for a change that keeps it. It also comes before the queued toggles are sent, which keep an
		// undo offer only once it is recorded.
		if (success && result) {
			if (options.keepsUndo) keepUndoOffered(base.revision, result.arrangement.revision);
			options.onSuccess?.(result.arrangement, base);
		}
		const outcome = await settleMutation(success ? result : undefined, error, options);
		if (!isUndoing.value) {
			await flushQueuedCollapse();
		}
		return outcome;
	};

	const settleMutation = async (
		result: { arrangement: RoomArrangement; createdGroupId?: string } | undefined,
		error: Error | undefined,
		options: InternalMutationOptions
	): Promise<RoomArrangementMutationResult> => {
		if (result) {
			confirmed.value = result.arrangement;
			working.value = withQueuedCollapse(result.arrangement);
			return { success: true, arrangement: result.arrangement, createdGroupId: result.createdGroupId };
		}

		if (confirmed.value) {
			working.value = withQueuedCollapse(confirmed.value);
		}

		const nameError = getNameError(error);
		if (nameError) {
			return { success: false, failure: "name", nameError };
		}

		if (isOutcomeUncertain(error)) {
			if (!options.undoStep) await reloadAfterUncertainOutcome(isConflict(error));
			return { success: false, failure: "uncertain" };
		}

		return { success: false, failure: "rejected" };
	};

	const reloadAfterUncertainOutcome = async (conflict: boolean) => {
		notifyError(
			t(conflict ? "pages.rooms.groups.notification.conflict" : "pages.rooms.groups.notification.outcomeUnknown")
		);
		await loadOverview();
	};

	let isFlushingCollapse = false;

	// Drains the live queue: a toggle made while an earlier one is sent is read when its turn comes.
	const flushQueuedCollapse = async () => {
		if (isFlushingCollapse) return;
		isFlushingCollapse = true;
		try {
			for (let next = queuedCollapse.entries().next(); !next.done; next = queuedCollapse.entries().next()) {
				const [groupId, collapsed] = next.value;
				queuedCollapse.delete(groupId);
				if (groupId === "ungrouped") {
					if (confirmed.value?.ungroupedCollapsed !== collapsed)
						await updatePreferences({ ungroupedCollapsed: collapsed });
					continue;
				}
				const group = confirmed.value?.groups.find((g) => g.id === groupId);
				if (group && group.collapsed !== collapsed) {
					await setGroupCollapsed(groupId, collapsed);
				}
			}
		} finally {
			isFlushingCollapse = false;
		}
	};

	const groupLabel = () => t("pages.rooms.groups.label");

	/** No further group can be created; a new one is only possible after deleting one. */
	const isGroupLimitReached = computed(() => (confirmed.value?.groups.length ?? 0) >= MAX_ROOM_GROUPS);

	const createGroup = (name: string, options: MutationOptions = {}): Promise<RoomArrangementMutationResult> => {
		if (isGroupLimitReached.value) {
			return Promise.resolve({ success: false, failure: "name", nameError: "LIMIT" });
		}
		return runMutation(
			"createGroup",
			(expectedRevision) => arrangementApi.roomArrangementControllerCreateGroup({ expectedRevision, name }),
			t("common.notifications.errors.notCreated", { type: groupLabel() }),
			undefined,
			(data: RoomGroupCreatedResponse) => data.createdGroupId,
			options
		);
	};

	const renameGroup = (groupId: string, name: string) =>
		runMutation(
			"renameGroup",
			(expectedRevision) => arrangementApi.roomArrangementControllerUpdateGroup(groupId, { expectedRevision, name }),
			t("common.notifications.errors.notSaved", { type: groupLabel() }),
			(draft) => {
				const group = draft.groups.find((g) => g.id === groupId);
				if (group) group.name = name;
			}
		);

	const setGroupCollapsed = (groupId: string, collapsed: boolean, options: MutationOptions = {}) =>
		runMutation(
			"collapseGroup",
			(expectedRevision) =>
				arrangementApi.roomArrangementControllerUpdateGroup(groupId, { expectedRevision, collapsed }),
			t("common.notifications.errors.notSaved", { type: groupLabel() }),
			(draft) => {
				const group = draft.groups.find((g) => g.id === groupId);
				if (group) group.collapsed = collapsed;
			},
			undefined,
			{ ...options, keepsUndo: true }
		);

	const queueCollapse = (groupIds: string[], collapsed: boolean) => {
		groupIds.forEach((groupId) => {
			queuedCollapse.set(groupId, collapsed);
			const group = working.value?.groups.find((g) => g.id === groupId);
			if (group) group.collapsed = collapsed;
			if (groupId === "ungrouped" && working.value) working.value.ungroupedCollapsed = collapsed;
		});
	};

	/**
	 * Collapses or expands a group. While another change is saved, the new state is shown at once and
	 * persisted when that change finished, instead of being dropped. Resolves to whether the state is applied.
	 */
	const requestGroupCollapsed = async (groupId: string, collapsed: boolean) => {
		if (
			!isReady.value ||
			!working.value ||
			(groupId !== "ungrouped" && !working.value.groups.some((g) => g.id === groupId))
		)
			return false;
		if (isMutating.value || isUndoing.value) {
			queueCollapse([groupId], collapsed);
			return true;
		}
		const result =
			groupId === "ungrouped"
				? await updatePreferences({ ungroupedCollapsed: collapsed })
				: await setGroupCollapsed(groupId, collapsed);
		return result.success;
	};

	const setAllGroupsCollapsed = async (collapsed: boolean) => {
		if (!isReady.value || !working.value) return false;
		if (isMutating.value || isUndoing.value) {
			queueCollapse(["ungrouped", ...working.value.groups.map((g) => g.id)], collapsed);
			return true;
		}
		queuedCollapse.clear();
		const result = await runMutation(
			"collapseAllGroups",
			(expectedRevision) =>
				arrangementApi.roomArrangementControllerUpdateGroupsCollapsed({ expectedRevision, collapsed }),
			t("common.notifications.errors.notSaved", { type: t("pages.rooms.groups.label", 2) }),
			(draft) => {
				draft.ungroupedCollapsed = collapsed;
				draft.groups.forEach((group) => {
					group.collapsed = collapsed;
				});
			},
			undefined,
			{ keepsUndo: true }
		);
		return result.success;
	};

	const deleteGroup = (groupId: string, disableFutureConfirmation = false) =>
		runMutation(
			"deleteGroup",
			(expectedRevision) =>
				arrangementApi.roomArrangementControllerDeleteGroup(
					groupId,
					disableFutureConfirmation ? { expectedRevision, disableFutureConfirmation } : { expectedRevision }
				),
			t("common.notifications.errors.notDeleted", { type: groupLabel() }),
			(draft) => {
				const index = draft.groups.findIndex((g) => g.id === groupId);
				if (index < 0) return;
				if (index < draft.ungroupedIndex) draft.ungroupedIndex--;
				const [removed] = draft.groups.splice(index, 1);
				draft.ungroupedRoomIds.push(...removed.roomIds);
				if (disableFutureConfirmation) draft.confirmGroupDeletion = false;
			},
			undefined,
			{
				onSuccess: (arrangement, base) => {
					const index = base.groups.findIndex((g) => g.id === groupId);
					const deleted = base.groups[index];
					if (!deleted || arrangement.revision === base.revision) return;
					recordUndo(
						arrangement.revision,
						{ kind: "deleteGroup", groupName: deleted.name, roomCount: deleted.roomIds.length },
						{
							type: "restoreGroup",
							name: deleted.name,
							collapsed: deleted.collapsed,
							index,
							ungroupedIndex: base.ungroupedIndex,
							roomIds: [...deleted.roomIds],
						}
					);
				},
			}
		);

	const updateGroupOrderCommand = (
		groupIds: string[],
		options: InternalMutationOptions = {},
		ungroupedIndex?: number
	) =>
		runMutation(
			"reorderGroups",
			(expectedRevision) =>
				arrangementApi.roomArrangementControllerUpdateGroupOrder({ expectedRevision, groupIds, ungroupedIndex }),
			t("common.notifications.errors.notMoved", { type: groupLabel() }),
			(draft) => {
				if (ungroupedIndex !== undefined) draft.ungroupedIndex = ungroupedIndex;
				const byId = new Map(draft.groups.map((g) => [g.id, g]));
				const reordered = groupIds.map((id) => byId.get(id)).filter((g) => g !== undefined);
				if (reordered.length === draft.groups.length) draft.groups = reordered;
			},
			undefined,
			options
		);

	/** Saves a new group order; the moved group names the change in the undo offer. */
	const updateGroupOrder = (groupIds: string[], movedGroupId?: string, ungroupedIndex?: number) =>
		updateGroupOrderCommand(
			groupIds,
			{
				onSuccess: (arrangement, base) => {
					if (arrangement.revision === base.revision) return;
					const movedGroup = arrangement.groups.find((g) => g.id === movedGroupId);
					recordUndo(
						arrangement.revision,
						{ kind: "reorderGroups", groupId: movedGroup?.id ?? null, groupName: movedGroup?.name ?? null },
						{
							type: "restoreGroupOrder",
							groupIds: base.groups.map((g) => g.id),
							ungroupedIndex: base.ungroupedIndex,
						}
					);
				},
			},
			ungroupedIndex
		);

	/**
	 * Saves a new section order given in page order, null standing for the ungrouped section.
	 * Without null (ungrouped section not shown) the ungrouped section keeps its saved index.
	 */
	const reorderSections = (sectionIds: (string | null)[], movedGroupId: string) => {
		const groupIds = sectionIds.filter((id): id is string => id !== null);
		const index = sectionIds.indexOf(null);
		const newUngroupedIndex = index >= 0 ? index : (working.value?.ungroupedIndex ?? 0);
		return updateGroupOrder(groupIds, movedGroupId, newUngroupedIndex);
	};

	const sectionName = (arrangement: RoomArrangement, groupId: string | null) =>
		groupId === null ? null : (arrangement.groups.find((g) => g.id === groupId)?.name ?? null);

	const isSectionCollapsed = (arrangement: RoomArrangement, groupId: string | null) =>
		groupId !== null && arrangement.groups.some((g) => g.id === groupId && g.collapsed);

	const moveRoomCommand = (command: RoomMoveCommand, options: InternalMutationOptions = {}) =>
		runMutation(
			"moveRoom",
			(expectedRevision) =>
				arrangementApi.roomArrangementControllerMoveRoom({
					expectedRevision,
					roomId: command.roomId,
					sourceGroupId: command.sourceGroupId,
					targetGroupId: command.targetGroupId,
					beforeRoomId: command.beforeRoomId,
				}),
			t("common.notifications.errors.notMoved", { type: t("common.labels.room") }),
			(draft) => applyRoomMove(draft, command),
			undefined,
			options
		);

	const moveRoom = (command: RoomMoveCommand) =>
		moveRoomCommand(command, {
			onSuccess: (arrangement, base) => {
				if (arrangement.revision === base.revision) return;
				recordUndo(
					arrangement.revision,
					{
						kind: "moveRoom",
						roomName: roomsById.value.get(command.roomId)?.name ?? "",
						targetName: sectionName(arrangement, command.targetGroupId),
						targetCollapsed: isSectionCollapsed(arrangement, command.targetGroupId),
						reordered: command.sourceGroupId === command.targetGroupId,
					},
					{ type: "restoreRooms", placements: getRestorePlacements(base, [command.roomId]) }
				);
			},
		});

	const moveRoomsCommand = (roomIds: string[], targetGroupId: string | null, options: InternalMutationOptions = {}) =>
		runMutation(
			"moveRooms",
			(expectedRevision) =>
				arrangementApi.roomArrangementControllerMoveRooms({ expectedRevision, roomIds, targetGroupId }),
			t("common.notifications.errors.notMoved", { type: t("common.labels.room", 2) }, 2),
			(draft) => applyRoomsMove(draft, roomIds, targetGroupId),
			undefined,
			options
		);

	const moveRooms = (roomIds: string[], targetGroupId: string | null) =>
		moveRoomsCommand(roomIds, targetGroupId, {
			onSuccess: (arrangement, base) => {
				if (arrangement.revision === base.revision) return;
				recordUndo(
					arrangement.revision,
					{
						kind: "moveRooms",
						count: roomIds.length,
						targetName: sectionName(arrangement, targetGroupId),
						targetCollapsed: isSectionCollapsed(arrangement, targetGroupId),
					},
					{ type: "restoreRooms", placements: getRestorePlacements(base, roomIds) }
				);
			},
		});

	// Undo
	const recordUndo = (revision: number, description: RoomArrangementUndoDescription, action: UndoRestore) => {
		undoActionId++;
		undoAction.value = { id: undoActionId, revision, description, ...action };
	};

	// A change that leaves everything an undo restores as it was moves the offer along to the new revision,
	// as long as nothing else was saved in between (the revision increases by exactly one).
	const keepUndoOffered = (baseRevision: number, newRevision: number) => {
		const action = undoAction.value;
		if (action && action.revision === baseRevision && newRevision === baseRevision + 1) {
			undoAction.value = { ...action, revision: newRevision };
		}
	};

	// Only offered while nothing changed since the action: the confirmed revision is still the one it produced.
	const isUndoOffered = computed(
		() => undoAction.value !== null && confirmed.value?.revision === undoAction.value.revision
	);
	const canUndo = computed(() => isUndoOffered.value && isReady.value && !isMutating.value && !isUndoing.value);

	const undoDescription = computed(() => undoAction.value?.description);
	const undoId = computed(() => undoAction.value?.id);

	const restoreRooms = async (placements: RoomPlacement[]) => {
		for (const placement of placements) {
			const current = confirmed.value;
			if (!current) return false;
			const section = findRoomSection(current, placement.roomId);
			const target =
				placement.groupId === null
					? current.ungroupedRoomIds
					: current.groups.find((g) => g.id === placement.groupId)?.roomIds;
			if (!section || !target) return false;

			const anchor = placement.beforeRoomId;
			const beforeRoomId = anchor !== null && anchor !== placement.roomId && target.includes(anchor) ? anchor : null;
			const result = await moveRoomCommand(
				{ roomId: placement.roomId, sourceGroupId: section.groupId, targetGroupId: placement.groupId, beforeRoomId },
				{ undoStep: true }
			);
			if (!result.success) return false;
		}
		return true;
	};

	const restoreGroup = async (action: {
		name: string;
		collapsed: boolean;
		index: number;
		roomIds: string[];
		ungroupedIndex?: number;
	}): Promise<UndoRestoreOutcome> => {
		// The group is created first, so at the limit nothing has been changed yet.
		const created = await createGroup(action.name, { undoStep: true });
		if (!created.success && created.failure === "name" && created.nameError === "LIMIT") return "limit";
		if (!created.success || !created.createdGroupId) return false;
		const groupId = created.createdGroupId;

		const arranged = new Set(
			[created.arrangement.ungroupedRoomIds, ...created.arrangement.groups.map((g) => g.roomIds)].flat()
		);
		const roomIds = action.roomIds.filter((id) => arranged.has(id));
		if (roomIds.length > 0) {
			const moved = await moveRoomsCommand(roomIds, groupId, { undoStep: true });
			if (!moved.success) return false;
		}

		const order = (confirmed.value?.groups ?? []).map((g) => g.id).filter((id) => id !== groupId);
		const targetIndex = Math.min(action.index, order.length);
		if (targetIndex < order.length || action.ungroupedIndex !== confirmed.value?.ungroupedIndex) {
			order.splice(targetIndex, 0, groupId);
			const reordered = await updateGroupOrderCommand(order, { undoStep: true }, action.ungroupedIndex);
			if (!reordered.success) return false;
		}

		if (action.collapsed) {
			const collapsed = await setGroupCollapsed(groupId, true, { undoStep: true });
			if (!collapsed.success) return false;
		}
		return true;
	};

	// Only possible while the same groups exist; anything else is a change made elsewhere.
	const restoreGroupOrder = async (groupIds: string[], ungroupedIndex?: number) => {
		const currentIds = (confirmed.value?.groups ?? []).map((g) => g.id);
		const isSameSet = currentIds.length === groupIds.length && groupIds.every((id) => currentIds.includes(id));
		if (!isSameSet) return false;
		const result = await updateGroupOrderCommand(groupIds, { undoStep: true }, ungroupedIndex);
		return result.success;
	};

	const runUndoRestore = (action: UndoRestore): Promise<UndoRestoreOutcome> => {
		switch (action.type) {
			case "restoreRooms":
				return restoreRooms(action.placements);
			case "restoreGroup":
				return restoreGroup(action);
			case "restoreGroupOrder":
				return restoreGroupOrder(action.groupIds, action.ungroupedIndex);
		}
	};

	/** Reverts the last undoable change with ordinary revisioned commands, one request at a time. */
	const undo = async () => {
		const action = undoAction.value;
		if (!action || !canUndo.value) return false;

		const requestEpoch = epoch;
		isUndoing.value = true;
		undoAction.value = null;
		lastMutationError = undefined;
		let outcome: UndoRestoreOutcome;
		try {
			outcome = await runUndoRestore(action);
		} finally {
			if (requestEpoch === epoch) isUndoing.value = false;
		}
		if (requestEpoch !== epoch) return false;

		if (outcome === "limit") {
			notifyError(t("pages.rooms.groups.validation.LIMIT", { max: MAX_ROOM_GROUPS }));
			await flushQueuedCollapse();
			return false;
		}
		if (!outcome) {
			// Without a failed request a precondition did not hold: the arrangement was changed elsewhere.
			const isUnknown = lastMutationError !== undefined && isOutcomeUnknown(lastMutationError);
			await reloadAfterUncertainOutcome(!isUnknown);
			// Toggles made while undoing were held back; sent now, they cannot later override a newer toggle.
			await flushQueuedCollapse();
			return false;
		}
		await flushQueuedCollapse();
		return true;
	};

	/** Withdraws the undo offer, e.g. when the page offering it is left. */
	const dismissUndo = () => {
		undoAction.value = null;
	};

	type ArrangementPreferences = Omit<UpdateRoomArrangementPreferencesBodyParams, "expectedRevision">;

	// Generic, so further preferences only need the regenerated body type.
	const updatePreferences = (preferences: ArrangementPreferences) =>
		runMutation(
			"updatePreferences",
			(expectedRevision) =>
				arrangementApi.roomArrangementControllerUpdatePreferences({ expectedRevision, ...preferences }),
			t("common.notification.error.preferences.update"),
			(draft) => {
				Object.assign(draft, preferences);
			},
			undefined,
			{ keepsUndo: Object.keys(preferences).every((key) => UNDO_NEUTRAL_PREFERENCES.has(key)) }
		);

	// Saved per user like the other preferences; the working snapshot reflects the optimistic state.
	const isOnboardingDismissed = computed(() => working.value?.groupingHintDismissed === true);

	const dismissOnboarding = async () => {
		const result = await updatePreferences({ groupingHintDismissed: true });
		return result.success;
	};

	const reset = () => {
		epoch++;
		latestLoadId++;
		confirmed.value = null;
		working.value = null;
		arrangementStatus.value = "idle";
		roomsStatus.value = "idle";
		pendingMutation.value = null;
		undoAction.value = null;
		isUndoing.value = false;
		queuedCollapse.clear();
	};

	watch(
		() => appStore.user?.id,
		(newUserId, oldUserId) => {
			if (oldUserId !== undefined && newUserId !== oldUserId) reset();
		}
	);
	watch(
		() => appStore.isLoggedIn,
		(isLoggedIn, wasLoggedIn) => {
			if (wasLoggedIn && !isLoggedIn) reset();
		}
	);

	return {
		confirmed,
		working,
		arrangementStatus,
		roomsStatus,
		pendingMutation,
		isLoading,
		isInitialLoading,
		hasLoadError,
		isReady,
		isMutating,
		canEdit,
		confirmGroupDeletion,
		groups,
		isGroupLimitReached,
		sectionOrder,
		ungroupedIndex,
		ungroupedCollapsed,
		unknownRoomIds,
		view,
		isEmpty,
		loadOverview,
		createGroup,
		renameGroup,
		setGroupCollapsed,
		requestGroupCollapsed,
		setAllGroupsCollapsed,
		deleteGroup,
		updateGroupOrder,
		reorderSections,
		moveRoom,
		moveRooms,
		isUndoing,
		isUndoOffered,
		undoDescription,
		undoId,
		undo,
		dismissUndo,
		isOnboardingDismissed,
		dismissOnboarding,
		updatePreferences,
		reset,
	};
});
