import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { useI18nGlobal } from "@/plugins/i18n";
import { RoomCreateParams, RoomItem } from "@/types/room/Room";
import { $axios } from "@/utils/api";
import { MoveItemBodyParams, RoomApiFactory, RoomArchivedItemResponse } from "@api-server";
import { notifyError, useNotificationStore } from "@data-app";
import { defineStore } from "pinia";
import { computed, ref } from "vue";

/** How long a deletion can be undone before it is sent. */
export const ROOM_DELETION_DELAY_MS = 10000;

export type RoomDeletionOutcome = { undone: boolean; deleted: string[]; failed: string[] };

export const useRoomStore = defineStore("room-store", () => {
	const PLURAL_COUNT = 2;
	const { t } = useI18nGlobal();
	const roomApi = RoomApiFactory(undefined, "/v3", $axios);

	const rooms = ref<RoomItem[]>([]);
	const archivedRooms = ref<RoomArchivedItemResponse[]>([]);
	const isEmpty = computed(() => rooms.value.length === 0);

	const { execute, isRunning: isLoading } = useSafeAxiosTask();

	const fetchRoomsPlain = async (options: { silent?: boolean } = {}) => {
		const { result } = await execute(
			roomApi.roomControllerGetRooms,
			options.silent
				? undefined
				: t("common.notifications.errors.notLoaded", { type: t("common.labels.room", PLURAL_COUNT) }, PLURAL_COUNT)
		);
		return result;
	};

	// Resolves to whether the rooms could be loaded; errors are logged and, unless silent, notified by fetchRoomsPlain.
	const fetchRooms = async (options: { silent?: boolean } = {}) => {
		const result = await fetchRoomsPlain(options);
		if (result) {
			// Rooms waiting for their deletion stay hidden, also when the list is loaded again meanwhile.
			rooms.value = result.data.data.filter((room) => !pendingDeletionIds.value.has(room.id));
		}
		return result !== undefined;
	};
	const fetchArchivedRooms = async () => {
		const { result } = await execute(
			roomApi.roomControllerGetArchivedRooms,
			t("common.notifications.errors.notLoaded", { type: t("common.labels.room", PLURAL_COUNT) }, PLURAL_COUNT)
		);
		if (result) archivedRooms.value = result.data.data.filter((room) => !pendingDeletionIds.value.has(room.id));
	};

	const createRoom = async (params: RoomCreateParams) =>
		await execute(
			() => roomApi.roomControllerCreateRoom(params),
			t("common.notifications.errors.notCreated", { type: t("common.labels.room") })
		);

	const moveRoom = async (params: MoveItemBodyParams) =>
		await execute(
			() => roomApi.roomControllerMoveRoom(params),
			t("common.notifications.errors.notMoved", { type: t("common.labels.room") })
		);

	// silent: the caller reports the outcome itself, e.g. once for several rooms.
	const deleteRoom = async (roomId: string, options: { silent?: boolean } = {}) =>
		await execute(
			() => roomApi.roomControllerDeleteRoom(roomId),
			options.silent ? undefined : t("common.notifications.errors.notDeleted", { type: t("common.labels.room") })
		);

	const copyRoom = async (roomId: string) =>
		await execute(
			() => roomApi.roomControllerCopyRoom(roomId),
			t("common.notifications.errors.notDuplicated", { type: t("common.labels.room") })
		);

	const leaveRoom = async (roomId: string) =>
		await execute(
			() => roomApi.roomControllerLeaveRoom(roomId),
			t("common.notifications.errors.notExited", { type: t("common.labels.room") })
		);

	// silent: the caller reports the outcome itself, e.g. once for several rooms.
	const archiveRoom = async (roomId: string, options: { silent?: boolean } = {}) =>
		await execute(
			() => roomApi.roomControllerArchiveRoom(roomId),
			options.silent ? undefined : t("common.notifications.errors.notArchived", { type: t("common.labels.room") })
		);

	// silent: the caller reports the outcome itself, e.g. once for several rooms.
	const unarchiveRoom = async (roomId: string, options: { silent?: boolean } = {}) =>
		await execute(
			() => roomApi.roomControllerUnarchiveRoom(roomId),
			options.silent ? undefined : t("common.notifications.errors.notRestored", { type: t("common.labels.room") })
		);

	// Deleting is delayed so it can be undone: the rooms disappear at once, the requests follow after the delay, when
	// the notification is closed, or when the page is unloaded. Navigating inside the app does not stop it.
	type PendingDeletion = {
		/** index -1: the room was not in the list, e.g. an archived room deleted from its own page. */
		removed: { room: { id: string; name: string }; listItem?: RoomItem; index: number }[];
		timer: ReturnType<typeof setTimeout>;
		closeNotification: () => void;
		settle: (outcome: RoomDeletionOutcome) => void;
	};
	const pendingDeletionIds = ref(new Set<string>());
	const pendingDeletions = new Set<PendingDeletion>();

	const forget = (pending: PendingDeletion) => {
		pendingDeletions.delete(pending);
		clearTimeout(pending.timer);
		pending.closeNotification();
		const ids = new Set(pending.removed.map(({ room }) => room.id));
		pendingDeletionIds.value = new Set([...pendingDeletionIds.value].filter((id) => !ids.has(id)));
	};

	const undoDeletion = (pending: PendingDeletion) => {
		if (!pendingDeletions.has(pending)) return;
		forget(pending);
		const restored = [...rooms.value];
		for (const { listItem, index } of pending.removed) {
			if (listItem && !restored.some((candidate) => candidate.id === listItem.id)) restored.splice(index, 0, listItem);
		}
		rooms.value = restored;
		pending.settle({ undone: true, deleted: [], failed: [] });
	};

	const commitDeletion = async (pending: PendingDeletion) => {
		if (!pendingDeletions.has(pending)) return;
		forget(pending);
		const deleted: string[] = [];
		const failed: string[] = [];
		for (const { room } of pending.removed) {
			const { success } = await deleteRoom(room.id, { silent: true });
			(success ? deleted : failed).push(room.id);
		}
		if (failed.length > 0) {
			notifyError(t("pages.rooms.deletion.failed", { count: failed.length }, failed.length));
			await fetchRooms({ silent: true });
		}
		pending.settle({ undone: false, deleted, failed });
	};

	/** Hides the rooms and deletes them after a delay unless the deletion is undone. Resolves once it is decided. */
	const scheduleDeletion = (targets: { id: string; name: string }[]) =>
		new Promise<RoomDeletionOutcome>((resolve) => {
			const fresh = targets.filter((target) => !pendingDeletionIds.value.has(target.id));
			if (fresh.length === 0) {
				resolve({ undone: false, deleted: [], failed: [] });
				return;
			}
			const ids = fresh.map((target) => target.id);
			// In ascending order, so inserting them again on undo restores every original position.
			const removed = fresh
				.map((room) => {
					const index = rooms.value.findIndex((candidate) => candidate.id === room.id);
					return { room, listItem: index === -1 ? undefined : rooms.value[index], index };
				})
				.sort((a, b) => a.index - b.index);
			pendingDeletionIds.value = new Set([...pendingDeletionIds.value, ...ids]);
			rooms.value = rooms.value.filter((room) => !ids.includes(room.id));
			archivedRooms.value = archivedRooms.value.filter((room) => !ids.includes(room.id));

			const pending: PendingDeletion = {
				removed,
				timer: setTimeout(() => void commitDeletion(pending), ROOM_DELETION_DELAY_MS),
				closeNotification: () => undefined,
				settle: resolve,
			};
			pendingDeletions.add(pending);
			const text =
				removed.length === 1
					? t("pages.rooms.deletion.pendingOne", { name: removed[0].room.name })
					: t("pages.rooms.deletion.pendingMany", { count: removed.length }, removed.length);
			pending.closeNotification = useNotificationStore().notify({
				text,
				status: "success",
				autoClose: false,
				action: { text: t("common.actions.undo"), handler: () => undoDeletion(pending) },
				// Closing the notification confirms the deletion right away.
				onClose: () => void commitDeletion(pending),
			});
		});

	// Closing or reloading the tab must not drop a deletion: the requests are sent while the page unloads.
	const sendPendingDeletionsOnUnload = () => {
		for (const pending of [...pendingDeletions]) {
			forget(pending);
			for (const { room } of pending.removed) {
				void fetch(`${$axios?.defaults.baseURL ?? ""}/v3/rooms/${room.id}`, {
					method: "DELETE",
					credentials: "include",
					keepalive: true,
				}).catch(() => undefined);
			}
		}
	};
	if (typeof window !== "undefined") window.addEventListener("pagehide", sendPendingDeletionsOnUnload);

	return {
		rooms,
		pendingDeletionIds,
		scheduleDeletion,
		archivedRooms,
		isLoading,
		isEmpty,
		fetchRooms,
		fetchArchivedRooms,
		fetchRoomsPlain,
		createRoom,
		copyRoom,
		moveRoom,
		deleteRoom,
		leaveRoom,
		archiveRoom,
		unarchiveRoom,
	};
});
