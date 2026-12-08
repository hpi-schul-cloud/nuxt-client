import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { useI18nGlobal } from "@/plugins/i18n";
import { RoomCreateParams, RoomItem } from "@/types/room/Room";
import { $axios } from "@/utils/api";
import { MoveItemBodyParams, RoomApiFactory, RoomArchivedItemResponse } from "@api-server";
import { notifyError, onBeforeLogout, useNotificationStore } from "@data-app";
import { useEventListener } from "@vueuse/core";
import { defineStore } from "pinia";
import { computed, onScopeDispose, Ref, ref } from "vue";

/** How long a deletion can be undone before it is sent. */
export const ROOM_DELETION_DELAY_MS = 10000;

/** How long, once the page is shown again from the back/forward cache, outcomes of deletions sent before are awaited. */
export const ROOM_DELETION_RECONCILE_MS = 5000;

export type RoomDeletionOutcome = {
	undone: boolean;
	deleted: string[];
	failed: string[];
	/** Sent, but no outcome arrived in time, e.g. after the back/forward cache; a later outcome is still handled. */
	unknown: string[];
};

export const useRoomStore = defineStore("room-store", () => {
	const PLURAL_COUNT = 2;
	const { t } = useI18nGlobal();
	const roomApi = RoomApiFactory(undefined, "/v3", $axios);

	const rooms = ref<RoomItem[]>([]);
	const archivedRooms = ref<RoomArchivedItemResponse[]>([]);
	const isEmpty = computed(() => rooms.value.length === 0);

	/** Rooms waiting for their deletion, from scheduling until their requests have completed; lists keep them hidden. */
	const pendingDeletionIds = ref(new Set<string>());
	/** Rooms known to be deleted. A list requested before their deletion completed may still contain them. */
	const deletedRoomIds = new Set<string>();

	// Remembers the rooms hidden from a list and the list's order including them, so undo puts every room back at its
	// original place, also when several deletions overlap and are undone in any order.
	const createHiddenRooms = <T extends { id: string }>(list: Ref<T[]>) => {
		const items = new Map<string, T>();
		let order: string[] = [];

		// A loaded list still contains the rooms waiting for their deletion: remember them and hide them.
		const load = (response: T[]) => {
			const loaded = response.filter((room) => !deletedRoomIds.has(room.id));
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

		const drop = (ids: string[]) => {
			forget(ids);
			list.value = list.value.filter((room) => !ids.includes(room.id));
		};

		return { load, hide, restore, forget, drop, has: (id: string) => items.has(id) };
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
		/** scheduled: can be undone; committing: requests are sent; done: undone, or settled with its outcomes. */
		state: "scheduled" | "committing" | "done";
		/** At most one request per room, whoever sends it: timer, notification or pagehide. */
		requests: Map<string, Promise<boolean>>;
		/** Whether the room was deleted, once its request has completed. */
		results: Map<string, boolean>;
		timer: ReturnType<typeof setTimeout>;
		closeNotification: () => void;
		settle: (outcome: RoomDeletionOutcome) => void;
		/** Resolves with the outcome once the deletion is settled. */
		finished: Promise<RoomDeletionOutcome>;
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
		pending.settle({ undone: true, deleted: [], failed: [], unknown: [] });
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

	const markDeleted = (ids: string[]) => {
		ids.forEach((id) => deletedRoomIds.add(id));
		unhide(ids);
		hiddenRooms.drop(ids);
		hiddenArchivedRooms.drop(ids);
	};

	const notifyDeletionFailed = (failed: string[]) =>
		notifyError(t("pages.rooms.deletion.failed", { count: failed.length }, failed.length));

	// An outcome that arrives after its deletion was settled without it: a deleted room leaves the lists, which may show
	// it again since they were reloaded; a room that was not deleted is reported, and the lists show it after a reload.
	const handleLateOutcome = (roomId: string, request: Promise<boolean> | undefined) =>
		void request?.then(async (success) => {
			if (success) {
				markDeleted([roomId]);
				return;
			}
			notifyDeletionFailed([roomId]);
			await reloadLists({ rooms: true, archived: true });
		});

	// The rooms stay hidden until every request has completed, or, after the back/forward cache, until their outcomes are
	// given up on. reload: false when the caller reloads the lists itself.
	const finishDeletion = async (pending: PendingDeletion, options: { reload: boolean }) => {
		if (pending.state === "done") return;
		pending.state = "done";
		pendingDeletions.delete(pending);
		const ids = pending.rooms.map(({ id }) => id);
		const deleted = ids.filter((id) => pending.results.get(id) === true);
		const failed = ids.filter((id) => pending.results.get(id) === false);
		const unknown = ids.filter((id) => !pending.results.has(id));
		markDeleted(deleted);
		// Whether these rooms still exist is left to the lists loaded from the server; their outcomes count on arrival.
		unhide(unknown);
		hiddenRooms.forget(unknown);
		hiddenArchivedRooms.forget(unknown);
		unknown.forEach((id) => handleLateOutcome(id, pending.requests.get(id)));
		const from = showAgain(failed);
		if (failed.length > 0) notifyDeletionFailed(failed);
		if (options.reload && (failed.length > 0 || unknown.length > 0)) {
			await reloadLists({ rooms: true, archived: from.archived || from.unknown || unknown.length > 0 });
		}
		pending.settle({ undone: false, deleted, failed, unknown });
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
	const scheduleDeletion = (targets: { id: string; name: string }[]): Promise<RoomDeletionOutcome> => {
		const fresh = targets.filter((target) => !pendingDeletionIds.value.has(target.id));
		if (fresh.length === 0) return Promise.resolve({ undone: false, deleted: [], failed: [], unknown: [] });

		const ids = new Set(fresh.map((target) => target.id));
		hiddenRooms.hide(ids);
		hiddenArchivedRooms.hide(ids);
		pendingDeletionIds.value = new Set([...pendingDeletionIds.value, ...ids]);

		let settle: PendingDeletion["settle"] = () => undefined;
		const finished = new Promise<RoomDeletionOutcome>((resolve) => (settle = resolve));
		const pending: PendingDeletion = {
			rooms: fresh,
			state: "scheduled",
			requests: new Map(),
			results: new Map(),
			timer: setTimeout(() => void commitDeletion(pending), ROOM_DELETION_DELAY_MS),
			closeNotification: () => undefined,
			settle,
			finished,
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
		return finished;
	};

	// pagehide may be the last chance to send anything, also when the page only enters the back/forward cache
	// (event.persisted): the deletion was intended, so every request not sent yet goes out with keepalive. The state is
	// kept, so if the page lives on the outcomes are handled as usual. On pageshow from the cache, outcomes are awaited
	// for a while; deletions still without one are settled with those rooms as unknown, not as deleted, and the lists are
	// reloaded from the server, so nothing waits forever or stays hidden. Outcomes arriving later are still handled.
	const sendPendingDeletionsOnPageHide = () => {
		for (const pending of [...pendingDeletions]) {
			if (pending.state === "scheduled") void commitDeletion(pending, { onPageHide: true });
			else pending.rooms.forEach(({ id }) => void sendDeletion(pending, id, true));
		}
	};
	const reconcileDeletionsOnPageShow = async (event: PageTransitionEvent) => {
		const committing = [...pendingDeletions].filter((pending) => pending.state === "committing");
		if (!event.persisted || committing.length === 0) return;
		let timer: ReturnType<typeof setTimeout> | undefined;
		await Promise.race([
			Promise.all(committing.map((pending) => pending.finished)),
			new Promise<void>((resolve) => (timer = setTimeout(resolve, ROOM_DELETION_RECONCILE_MS))),
		]);
		clearTimeout(timer);
		const unsettled = committing.filter((pending) => pending.state !== "done");
		if (unsettled.length === 0) return;
		await Promise.all(unsettled.map((pending) => finishDeletion(pending, { reload: false })));
		await reloadLists({ rooms: true, archived: true });
	};
	useEventListener("pagehide", sendPendingDeletionsOnPageHide);
	useEventListener("pageshow", (event) => void reconcileDeletionsOnPageShow(event));

	// A logout ends the session before pagehide could send anything, so pending deletions are sent before it.
	const commitPendingDeletions = () => {
		if (pendingDeletions.size === 0) return undefined;
		return Promise.all(
			[...pendingDeletions].map((pending) => {
				void commitDeletion(pending);
				return pending.finished;
			})
		);
	};
	onScopeDispose(onBeforeLogout(commitPendingDeletions));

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
