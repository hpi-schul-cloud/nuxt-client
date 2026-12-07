import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { useI18nGlobal } from "@/plugins/i18n";
import { RoomCreateParams, RoomItem } from "@/types/room/Room";
import { $axios } from "@/utils/api";
import { MoveItemBodyParams, RoomApiFactory, RoomArchivedItemResponse } from "@api-server";
import { notifyError, useNotificationStore } from "@data-app";
import { defineStore } from "pinia";
import { computed, Ref, ref } from "vue";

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

	/** Rooms waiting for their deletion, from scheduling until their requests have completed; lists keep them hidden. */
	const pendingDeletionIds = ref(new Set<string>());

	// Remembers the rooms hidden from a list and the list's order including them, so undo puts every room back at its
	// original place, also when several deletions overlap and are undone in any order.
	const createHiddenRooms = <T extends { id: string }>(list: Ref<T[]>) => {
		const items = new Map<string, T>();
		let order: string[] = [];

		// A loaded list still contains the rooms waiting for their deletion: remember them and hide them.
		const load = (loaded: T[]) => {
			order = loaded.map((room) => room.id);
			for (const room of loaded) if (pendingDeletionIds.value.has(room.id)) items.set(room.id, room);
			list.value = loaded.filter((room) => !pendingDeletionIds.value.has(room.id));
		};

		const hide = (ids: Set<string>) => {
			if (items.size === 0) order = list.value.map((room) => room.id);
			for (const room of list.value) if (ids.has(room.id)) items.set(room.id, room);
			list.value = list.value.filter((room) => !ids.has(room.id));
		};

		// Each room goes back before the first room that originally followed it and is still shown.
		const restore = (ids: string[]) => {
			const restored = [...list.value];
			for (const id of ids) {
				const room = items.get(id);
				items.delete(id);
				if (!room || restored.some((candidate) => candidate.id === id)) continue;
				const at = order.indexOf(id);
				const following = new Set(at === -1 ? [] : order.slice(at + 1));
				const index = restored.findIndex((candidate) => following.has(candidate.id));
				restored.splice(index === -1 ? restored.length : index, 0, room);
			}
			list.value = restored;
		};

		const forget = (ids: string[]) => ids.forEach((id) => items.delete(id));

		return { load, hide, restore, forget, has: (id: string) => items.has(id) };
	};
	const hiddenRooms = createHiddenRooms(rooms);
	const hiddenArchivedRooms = createHiddenRooms(archivedRooms);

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
		if (result) hiddenRooms.load(result.data.data);
		return result !== undefined;
	};
	const fetchArchivedRooms = async (options: { silent?: boolean } = {}) => {
		const { result } = await execute(
			roomApi.roomControllerGetArchivedRooms,
			options.silent
				? undefined
				: t("common.notifications.errors.notLoaded", { type: t("common.labels.room", PLURAL_COUNT) }, PLURAL_COUNT)
		);
		if (result) hiddenArchivedRooms.load(result.data.data);
		return result !== undefined;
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
	// the notification is closed, or when the page is hidden. Navigating inside the app does not stop it.
	type PendingDeletion = {
		rooms: { id: string; name: string }[];
		/** scheduled: can be undone; committing: requests are sent; done: undone or every outcome handled. */
		state: "scheduled" | "committing" | "done";
		/** At most one request per room, whoever sends it: timer, notification or pagehide. */
		requests: Map<string, Promise<boolean>>;
		/** Whether the room was deleted, once its request has completed. */
		results: Map<string, boolean>;
		timer: ReturnType<typeof setTimeout>;
		closeNotification: () => void;
		settle: (outcome: RoomDeletionOutcome) => void;
	};
	const pendingDeletions = new Set<PendingDeletion>();

	const unhide = (ids: string[]) => {
		pendingDeletionIds.value = new Set([...pendingDeletionIds.value].filter((id) => !ids.includes(id)));
	};

	// Shows the rooms again in the list they were hidden from; says which lists that were and whether some room was in
	// none of them, e.g. one deleted from its own page before its list was loaded.
	const showAgain = (ids: string[]) => {
		const from = {
			rooms: ids.some(hiddenRooms.has),
			archived: ids.some(hiddenArchivedRooms.has),
			unknown: ids.some((id) => !hiddenRooms.has(id) && !hiddenArchivedRooms.has(id)),
		};
		unhide(ids);
		hiddenRooms.restore(ids);
		hiddenArchivedRooms.restore(ids);
		return from;
	};

	const reloadLists = async (lists: { rooms: boolean; archived: boolean }) => {
		await Promise.all([
			lists.rooms ? fetchRooms({ silent: true }) : undefined,
			lists.archived ? fetchArchivedRooms({ silent: true }) : undefined,
		]);
	};

	const stopUndo = (pending: PendingDeletion, state: PendingDeletion["state"]) => {
		pending.state = state;
		clearTimeout(pending.timer);
		pending.closeNotification();
	};

	const undoDeletion = (pending: PendingDeletion) => {
		if (pending.state !== "scheduled") return;
		stopUndo(pending, "done");
		pendingDeletions.delete(pending);
		const from = showAgain(pending.rooms.map(({ id }) => id));
		if (from.unknown) void reloadLists({ rooms: true, archived: true });
		pending.settle({ undone: true, deleted: [], failed: [] });
	};

	// Sent with keepalive, so the request outlives the page.
	const deleteRoomOnPageHide = (roomId: string) =>
		fetch(`${$axios?.defaults.baseURL ?? ""}/v3/rooms/${roomId}`, {
			method: "DELETE",
			credentials: "include",
			keepalive: true,
		}).then(
			(response) => response.ok,
			() => false
		);

	const sendDeletion = (pending: PendingDeletion, roomId: string, onPageHide: boolean) => {
		const sent = pending.requests.get(roomId);
		if (sent) return sent;
		const request = (
			onPageHide ? deleteRoomOnPageHide(roomId) : deleteRoom(roomId, { silent: true }).then(({ success }) => success)
		).then((success) => {
			pending.results.set(roomId, success);
			return success;
		});
		pending.requests.set(roomId, request);
		return request;
	};

	// The rooms stay hidden until every request has completed. reload: false when the caller reloads the lists itself.
	const finishDeletion = async (pending: PendingDeletion, options: { reload: boolean }) => {
		if (pending.state === "done") return;
		pending.state = "done";
		pendingDeletions.delete(pending);
		const ids = pending.rooms.map(({ id }) => id);
		// A room without a result only occurs after returning from the back/forward cache; the lists are reloaded then.
		const failed = ids.filter((id) => pending.results.get(id) === false);
		const deleted = ids.filter((id) => !failed.includes(id));
		unhide(deleted);
		hiddenRooms.forget(deleted);
		hiddenArchivedRooms.forget(deleted);
		if (failed.length > 0) {
			notifyError(t("pages.rooms.deletion.failed", { count: failed.length }, failed.length));
			const from = showAgain(failed);
			if (options.reload) await reloadLists({ rooms: true, archived: from.archived || from.unknown });
		}
		pending.settle({ undone: false, deleted, failed });
	};

	const commitDeletion = async (pending: PendingDeletion, options: { onPageHide: boolean } = { onPageHide: false }) => {
		if (pending.state !== "scheduled") return;
		stopUndo(pending, "committing");
		if (options.onPageHide) pending.rooms.forEach(({ id }) => void sendDeletion(pending, id, true));
		// One after another; a request already sent on pagehide is awaited, not sent again.
		for (const { id } of pending.rooms) await sendDeletion(pending, id, false);
		await finishDeletion(pending, { reload: true });
	};

	/** Hides the rooms and deletes them after a delay unless the deletion is undone. Resolves once it is decided. */
	const scheduleDeletion = (targets: { id: string; name: string }[]) =>
		new Promise<RoomDeletionOutcome>((resolve) => {
			const fresh = targets.filter((target) => !pendingDeletionIds.value.has(target.id));
			if (fresh.length === 0) {
				resolve({ undone: false, deleted: [], failed: [] });
				return;
			}
			const ids = new Set(fresh.map((target) => target.id));
			hiddenRooms.hide(ids);
			hiddenArchivedRooms.hide(ids);
			pendingDeletionIds.value = new Set([...pendingDeletionIds.value, ...ids]);

			const pending: PendingDeletion = {
				rooms: fresh,
				state: "scheduled",
				requests: new Map(),
				results: new Map(),
				timer: setTimeout(() => void commitDeletion(pending), ROOM_DELETION_DELAY_MS),
				closeNotification: () => undefined,
				settle: resolve,
			};
			pendingDeletions.add(pending);
			const text =
				fresh.length === 1
					? t("pages.rooms.deletion.pendingOne", { name: fresh[0].name })
					: t("pages.rooms.deletion.pendingMany", { count: fresh.length }, fresh.length);
			pending.closeNotification = useNotificationStore().notify({
				text,
				status: "success",
				autoClose: false,
				action: { text: t("common.actions.undo"), handler: () => undoDeletion(pending) },
				// Closing the notification confirms the deletion right away.
				onClose: () => void commitDeletion(pending),
			});
		});

	// pagehide may be the last chance to send anything, also when the page only enters the back/forward cache
	// (event.persisted): the deletion was intended, so every request not sent yet goes out with keepalive. The state is
	// kept, so if the page lives on the outcomes are handled as usual. On pageshow from the cache, deletions whose
	// outcome never arrived count as done and the lists are reloaded, so nothing waits forever or stays hidden.
	const sendPendingDeletionsOnPageHide = () => {
		for (const pending of [...pendingDeletions]) {
			if (pending.state === "scheduled") void commitDeletion(pending, { onPageHide: true });
			else pending.rooms.forEach(({ id }) => void sendDeletion(pending, id, true));
		}
	};
	const reconcileDeletionsOnPageShow = async (event: PageTransitionEvent) => {
		const committing = [...pendingDeletions].filter((pending) => pending.state === "committing");
		if (!event.persisted || committing.length === 0) return;
		await Promise.all(committing.map((pending) => finishDeletion(pending, { reload: false })));
		await reloadLists({ rooms: true, archived: true });
	};
	if (typeof window !== "undefined") {
		window.addEventListener("pagehide", sendPendingDeletionsOnPageHide);
		window.addEventListener("pageshow", (event) => void reconcileDeletionsOnPageShow(event));
	}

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
