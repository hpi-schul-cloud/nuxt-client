import RoomGrid from "./RoomGrid.vue";
import RoomGroupDeleteDialog from "./RoomGroupDeleteDialog.vue";
import RoomGroupedOverview from "./RoomGroupedOverview.vue";
import RoomGroupNameDialog from "./RoomGroupNameDialog.vue";
import RoomGroupSection from "./RoomGroupSection.vue";
import RoomGroupsOnboardingLine from "./RoomGroupsOnboardingLine.vue";
import RoomMoveDialog from "./RoomMoveDialog.vue";
import { RoomItem } from "@/types/room/Room";
import { askDeletion, askDeletionForItem } from "@/utils/confirmation-dialog.utils";
import {
	createTestEnvStore,
	mockApi,
	mockApiResponse,
	roomArrangementResponseFactory,
	roomGroupResponseFactory,
	roomItemFactory,
} from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import {
	RoomApiFactory,
	RoomArrangementApiFactory,
	RoomArrangementResponse,
	RoomItemResponseAllowedOperations,
	RoomListResponse,
} from "@api-server";
import { useNotificationStore } from "@data-app";
import { applyRoomMove, applyRoomsMove, useRoomArrangementStore, useRoomStore } from "@data-room";
import { createTestingPinia } from "@pinia/testing";
import { logger } from "@util-logger";
import { flushPromises } from "@vue/test-utils";
import { AxiosError, AxiosHeaders } from "axios";
import { cloneDeep, omit } from "lodash-es";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";

vi.mock("@api-server");
vi.mock("@/utils/confirmation-dialog.utils", () => ({
	askDeletion: vi.fn().mockResolvedValue(true),
	askDeletionForItem: vi.fn().mockResolvedValue(true),
}));

type ArrangementApi = ReturnType<typeof RoomArrangementApiFactory>;

const arrangeable = { arrangeRooms: true } as unknown as RoomItemResponseAllowedOperations;

describe("RoomGroupedOverview", () => {
	let wrapper: ReturnType<typeof mount<typeof RoomGroupedOverview>> | undefined;
	let arrangementApi: Mocked<ArrangementApi>;
	let roomApi: Mocked<ReturnType<typeof RoomApiFactory>>;
	let rooms: RoomItem[];

	const groupA = roomGroupResponseFactory.build({ id: "aaaaaaaaaaaaaaaaaaaaaaaa", name: "Informatik" });
	const groupB = roomGroupResponseFactory.build({ id: "bbbbbbbbbbbbbbbbbbbbbbbb", name: "Deutsch" });

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		arrangementApi = mockApi<ArrangementApi>();
		roomApi = mockApi<ReturnType<typeof RoomApiFactory>>();
		vi.mocked(RoomArrangementApiFactory).mockReturnValue(arrangementApi);
		vi.mocked(RoomApiFactory).mockReturnValue(roomApi);
		vi.spyOn(logger, "error").mockImplementation(vi.fn());
		vi.mocked(askDeletion).mockClear();
		vi.mocked(askDeletionForItem).mockClear();
		// jsdom has no scrollIntoView; a new group is scrolled into view after every creation.
		HTMLElement.prototype.scrollIntoView = vi.fn();

		rooms = roomItemFactory.buildList(3, { allowedOperations: arrangeable });
		roomApi.roomControllerGetRooms.mockImplementation(async () =>
			mockApiResponse<RoomListResponse>({ data: { data: rooms } })
		);
	});

	afterEach(() => {
		wrapper?.unmount();
		vi.useRealTimers();
		Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
	});

	const respond = (arrangement: RoomArrangementResponse) => mockApiResponse({ data: arrangement });

	const setup = async (
		arrangement: Partial<RoomArrangementResponse> = {},
		options: { messages?: Record<string, string> } = {}
	) => {
		const initial = roomArrangementResponseFactory.build({
			revision: 5,
			ungroupedRoomIds: rooms.slice(0, 1).map((room) => room.id),
			groups: [
				{ ...groupA, roomIds: rooms.slice(1).map((room) => room.id) },
				{ ...groupB, roomIds: [] },
			],
			...arrangement,
		});
		const server = useFakeArrangementServer(initial);
		await useRoomArrangementStore().loadOverview();

		const i18n = options.messages ? createTestingI18n({ messages: { en: options.messages } }) : createTestingI18n();
		wrapper = mount(RoomGroupedOverview, {
			global: {
				plugins: [createTestingVuetify(), i18n],
				stubs: { RouterLink: true, UseFocusTrap: true },
			},
			attachTo: document.body,
		});
		await flushPromises();
		return { wrapper, initial, server };
	};

	// Applies every mutation like the backend does, so undo sequences can be followed end to end.
	const useFakeArrangementServer = (initial: RoomArrangementResponse) => {
		let state = cloneDeep(initial);
		let createdCount = 0;
		const commit = () => {
			state = { ...state, revision: state.revision + 1 };
			return respond(cloneDeep(state));
		};
		arrangementApi.roomArrangementControllerGetArrangement.mockImplementation(async () => respond(cloneDeep(state)));
		arrangementApi.roomArrangementControllerMoveRoom.mockImplementation(async (body) => {
			applyRoomMove(state, body);
			return commit();
		});
		arrangementApi.roomArrangementControllerMoveRooms.mockImplementation(async (body) => {
			applyRoomsMove(state, body.roomIds, body.targetGroupId);
			return commit();
		});
		arrangementApi.roomArrangementControllerUpdateGroup.mockImplementation(async (groupId, body) => {
			const group = state.groups.find((g) => g.id === groupId);
			if (group && body.collapsed !== undefined) group.collapsed = body.collapsed;
			if (group && body.name !== undefined) group.name = body.name;
			return commit();
		});
		arrangementApi.roomArrangementControllerUpdateGroupsCollapsed.mockImplementation(async (body) => {
			state.groups.forEach((group) => {
				group.collapsed = body.collapsed;
			});
			return commit();
		});
		arrangementApi.roomArrangementControllerUpdateGroupOrder.mockImplementation(async (body) => {
			state.groups = body.groupIds.map((id) => state.groups.find((g) => g.id === id)).filter((g) => g !== undefined);
			return commit();
		});
		arrangementApi.roomArrangementControllerDeleteGroup.mockImplementation(async (groupId) => {
			const group = state.groups.find((g) => g.id === groupId);
			state.groups = state.groups.filter((g) => g.id !== groupId);
			state.ungroupedRoomIds.push(...(group?.roomIds ?? []));
			return commit();
		});
		arrangementApi.roomArrangementControllerUpdatePreferences.mockImplementation(async (body) => {
			Object.assign(state, omit(body, "expectedRevision"));
			return commit();
		});
		arrangementApi.roomArrangementControllerCreateGroup.mockImplementation(async (body) => {
			createdCount++;
			const id = `${createdCount}`.padStart(24, "c");
			state.groups.push({ id, name: body.name, collapsed: false, roomIds: [] });
			const response = commit();
			return mockApiResponse({ data: { ...response.data, createdGroupId: id } });
		});
		return { getState: () => state };
	};

	const sections = () => wrapper?.findAllComponents(RoomGroupSection) ?? [];
	// Undo is offered through the shared success notification with an undo action (same as archiving).
	const undoNotification = () => useNotificationStore().notifierItems.find((item) => item.action !== undefined);
	const undoSnackbarText = () => undoNotification()?.text ?? "";
	const clickInDocument = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();
	const answerRoomDeleteDialog = async (confirmed: boolean) => {
		clickInDocument(`[data-testid='${confirmed ? "room-delete-confirm" : "room-delete-cancel"}']`);
		await flushPromises();
	};
	const roomDeleteDialogText = (testId: string) =>
		document.querySelector(`[data-testid='${testId}']`)?.textContent?.trim();
	const isDisabled = (testId: string) => wrapper!.get(`[data-testid='${testId}']`).attributes("disabled") !== undefined;
	const selectAllRooms = async () => {
		await wrapper!.get("[data-testid='room-selection-start']").trigger("click");
		await wrapper!.get("[data-testid='room-selection-all'] input").setValue(true);
	};
	const withPermissions = (operations: Partial<RoomItemResponseAllowedOperations>) =>
		rooms.forEach((room) => {
			room.allowedOperations = { ...arrangeable, ...operations } as RoomItemResponseAllowedOperations;
		});

	describe("rendering", () => {
		it("renders the fixed ungrouped section first, followed by the named groups in saved order", async () => {
			await setup();

			const testIds = sections().map((section) => section.attributes("data-testid"));
			expect(testIds).toEqual(["room-group-ungrouped", "room-group-0", "room-group-1"]);
			expect(sections()[0].classes()).toContain("room-group-sortable-item");
		});

		it("renders empty groups", async () => {
			await setup();

			expect(wrapper?.find("[data-testid='room-group-1'] [data-testid='room-group-empty']").exists()).toBe(true);
		});

		it("keeps index based room test ids unique across the overview", async () => {
			await setup();

			const ids = wrapper?.findAll("[data-testid^='board-grid-item-']").map((item) => item.attributes("data-testid"));
			expect(ids).toEqual(["board-grid-item-0", "board-grid-item-1", "board-grid-item-2"]);
		});

		it("offers adding a group with zero rooms and without room creation permission", async () => {
			rooms = [];
			await setup({ ungroupedRoomIds: [], groups: [] });

			wrapper?.vm.openCreateDialog();
			await flushPromises();
			expect(wrapper?.getComponent(RoomGroupNameDialog).props("modelValue")).toBe(true);
		});

		it("shows a retry state instead of an empty arrangement when the arrangement cannot be loaded", async () => {
			arrangementApi.roomArrangementControllerGetArrangement.mockRejectedValue(new Error("failed"));
			await useRoomArrangementStore().loadOverview();
			wrapper = mount(RoomGroupedOverview, {
				global: { plugins: [createTestingVuetify(), createTestingI18n()], stubs: { RouterLink: true } },
			});

			expect(wrapper.find("[data-testid='room-groups-load-error']").exists()).toBe(true);
			expect(wrapper.findAll("[data-testid^='board-grid-item-']")).toHaveLength(3);
			expect(wrapper.find("[data-testid='room-group-grid']").exists()).toBe(false);

			arrangementApi.roomArrangementControllerGetArrangement.mockResolvedValue(
				respond(roomArrangementResponseFactory.build())
			);
			await wrapper.get("[data-testid='room-groups-retry']").trigger("click");
			await flushPromises();

			expect(wrapper.find("[data-testid='room-groups-load-error']").exists()).toBe(false);
		});
	});

	describe("moving rooms", () => {
		it("moves a room via the move dialog with exactly one appending command", async () => {
			await setup();

			sections()[0].vm.$emit("move-to-group", rooms[0]);
			await flushPromises();
			const dialog = wrapper?.findComponent(RoomMoveDialog);
			expect(dialog?.props("currentKey")).toBe("ungrouped");
			dialog?.vm.$emit("confirm", groupB.id);
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerMoveRoom).toHaveBeenCalledTimes(1);
			expect(arrangementApi.roomArrangementControllerMoveRoom).toHaveBeenCalledWith({
				expectedRevision: 5,
				roomId: rooms[0].id,
				sourceGroupId: null,
				targetGroupId: groupB.id,
				beforeRoomId: null,
			});
		});

		it("confirms a move into a collapsed group visibly and focuses that group's toggle", async () => {
			await setup({
				groups: [
					{ ...groupA, roomIds: rooms.slice(1).map((room) => room.id) },
					{ ...groupB, roomIds: [], collapsed: true },
				],
			});

			sections()[0].vm.$emit("move-to-group", rooms[0]);
			await flushPromises();
			wrapper?.findComponent(RoomMoveDialog).vm.$emit("confirm", groupB.id);
			await flushPromises();
			wrapper?.findComponent(RoomMoveDialog).vm.$emit("after-leave");
			await flushPromises();

			expect(undoSnackbarText()).toContain("pages.rooms.groups.notification.movedIntoCollapsed");
			expect(document.activeElement?.getAttribute("data-testid")).toBe("room-group-toggle");
			expect(document.activeElement?.closest("[data-group-id]")?.getAttribute("data-group-id")).toBe(groupB.id);
		});

		it("offers moving rooms even without a group so one can be created", async () => {
			await setup({ groups: [] });

			expect(sections()[0].findComponent(RoomGrid).props("canMoveToGroup")).toBe(true);
		});

		it("converts a completed drag between sections into exactly one command", async () => {
			await setup();
			const sortable = sections()[0].findComponent({ name: "Sortable" });
			const target = wrapper?.get("[data-testid='room-group-0'] [data-testid='room-group-grid']").element;
			const source = sortable.element;
			const item = wrapper?.get(`[data-room-id='${rooms[0].id}']`).element;

			sortable.vm.$emit("start", { item });
			sortable.vm.$emit("end", { item, from: source, to: target, oldIndex: 0, newIndex: 1 });
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerMoveRoom).toHaveBeenCalledTimes(1);
			expect(arrangementApi.roomArrangementControllerMoveRoom).toHaveBeenCalledWith({
				expectedRevision: 5,
				roomId: rooms[0].id,
				sourceGroupId: null,
				targetGroupId: groupA.id,
				beforeRoomId: rooms[2].id,
			});
		});

		it("writes nothing for a drop at the original position", async () => {
			await setup();
			const sortable = sections()[1].findComponent({ name: "Sortable" });
			const item = wrapper?.get(`[data-room-id='${rooms[1].id}']`).element;

			sortable.vm.$emit("end", { item, from: sortable.element, to: sortable.element, oldIndex: 0, newIndex: 0 });
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerMoveRoom).not.toHaveBeenCalled();
		});

		it("moves a room later via its menu and keeps the focus on the moved room's menu", async () => {
			await setup();

			await wrapper?.get(`[data-room-id='${rooms[1].id}'] [data-testid='room-card-menu']`).trigger("click");
			clickInDocument("[data-testid='room-card-menu-move-later']");
			(document.activeElement as HTMLElement | null)?.blur();
			await flushPromises();

			expect(document.activeElement).toBe(
				wrapper?.get(`[data-room-id='${rooms[1].id}'] [data-testid='room-card-menu']`).element
			);

			expect(arrangementApi.roomArrangementControllerMoveRoom).toHaveBeenCalledWith(
				expect.objectContaining({
					roomId: rooms[1].id,
					sourceGroupId: groupA.id,
					targetGroupId: groupA.id,
					beforeRoomId: null,
				})
			);
		});
	});

	describe("groups", () => {
		it("persists collapsing a group", async () => {
			const { initial } = await setup();
			arrangementApi.roomArrangementControllerUpdateGroup.mockResolvedValue(
				respond({ ...initial, revision: 6, groups: [{ ...initial.groups[0], collapsed: true }, initial.groups[1]] })
			);

			await wrapper?.get("[data-testid='room-group-0'] [data-testid='room-group-toggle']").trigger("click");
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerUpdateGroup).toHaveBeenCalledWith(groupA.id, {
				expectedRevision: 5,
				collapsed: true,
			});
			expect(
				wrapper?.get("[data-testid='room-group-0'] [data-testid='room-group-toggle']").attributes("aria-expanded")
			).toBe("false");
		});

		it("creates a group and closes the dialog on success", async () => {
			const { initial } = await setup();
			const createdId = "cccccccccccccccccccccccc";
			arrangementApi.roomArrangementControllerCreateGroup.mockResolvedValue(
				mockApiResponse({
					data: {
						...initial,
						revision: 6,
						groups: [...initial.groups, { id: createdId, name: "Mathe", collapsed: false, roomIds: [] }],
						createdGroupId: createdId,
					},
				})
			);

			wrapper?.vm.openCreateDialog();
			await flushPromises();
			const dialog = wrapper?.findComponent(RoomGroupNameDialog);
			expect(dialog?.props("modelValue")).toBe(true);
			dialog?.vm.$emit("submit", "Mathe");
			await flushPromises();

			expect(useNotificationStore().notifierItems[0]).toMatchObject({
				status: "success",
				text: "pages.rooms.groups.announce.created",
			});
			expect(arrangementApi.roomArrangementControllerCreateGroup).toHaveBeenCalledWith({
				expectedRevision: 5,
				name: "Mathe",
			});
			expect(dialog?.props("modelValue")).toBe(false);
			expect(wrapper?.find(`[data-group-id='${createdId}']`).exists()).toBe(true);
		});

		it("keeps the name dialog open with an inline error when the server rejects the name", async () => {
			await setup();
			arrangementApi.roomArrangementControllerCreateGroup.mockRejectedValue(
				new AxiosError("Bad Request", "ERR_BAD_REQUEST", undefined, undefined, {
					status: 400,
					statusText: "",
					headers: {},
					config: { headers: new AxiosHeaders() },
					data: { code: 400, type: "ROOM_GROUP_NAME_DUPLICATE", title: "", message: "", details: { field: "name" } },
				})
			);

			wrapper?.vm.openCreateDialog();
			await flushPromises();
			const dialog = wrapper?.findComponent(RoomGroupNameDialog);
			dialog?.vm.$emit("submit", "Informatik");
			await flushPromises();

			expect(dialog?.props("modelValue")).toBe(true);
			expect(dialog?.props("serverError")).toBe("DUPLICATE");
		});

		it("asks for confirmation before deleting and sends the opt-out with the delete", async () => {
			await setup();

			sections()[1].vm.$emit("delete");
			await flushPromises();
			const dialog = wrapper?.findComponent(RoomGroupDeleteDialog);
			expect(dialog?.props("modelValue")).toBe(true);
			expect(arrangementApi.roomArrangementControllerDeleteGroup).not.toHaveBeenCalled();

			dialog?.vm.$emit("confirm", true);
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerDeleteGroup).toHaveBeenCalledWith(groupA.id, {
				expectedRevision: 5,
				disableFutureConfirmation: true,
			});
		});

		it("does not delete when the confirmation is cancelled", async () => {
			await setup();

			sections()[1].vm.$emit("delete");
			await flushPromises();
			wrapper?.findComponent(RoomGroupDeleteDialog).vm.$emit("cancel");
			await flushPromises();

			expect(wrapper?.findComponent(RoomGroupDeleteDialog).props("modelValue")).toBe(false);
			expect(arrangementApi.roomArrangementControllerDeleteGroup).not.toHaveBeenCalled();
		});

		describe("focus after a dialog is cancelled", () => {
			it("returns focus to the group menu after cancelling the delete dialog", async () => {
				await setup();

				sections()[1].vm.$emit("delete");
				await flushPromises();
				const dialog = wrapper?.findComponent(RoomGroupDeleteDialog);
				dialog?.vm.$emit("cancel");
				dialog?.vm.$emit("after-leave");
				await flushPromises();

				const focusedGroup = document.activeElement?.closest("[data-group-id]");
				expect(document.activeElement?.getAttribute("data-testid")).toBe("room-group-menu");
				expect(focusedGroup?.getAttribute("data-group-id")).toBe(groupA.id);
			});

			it.each([
				{ withDialog: true, confirmGroupDeletion: true },
				{ withDialog: false, confirmGroupDeletion: false },
			])(
				"returns focus to the group menu when deleting fails (dialog: $withDialog)",
				async ({ withDialog, confirmGroupDeletion }) => {
					await setup({ confirmGroupDeletion });
					arrangementApi.roomArrangementControllerDeleteGroup.mockRejectedValue(
						new AxiosError("Server Error", "ERR_BAD_RESPONSE", undefined, undefined, {
							status: 500,
							statusText: "",
							headers: {},
							config: { headers: new AxiosHeaders() },
							data: { code: 500, type: "INTERNAL", title: "", message: "" },
						})
					);
					(document.activeElement as HTMLElement | null)?.blur();

					sections()[1].vm.$emit("delete");
					await flushPromises();
					const dialog = wrapper?.findComponent(RoomGroupDeleteDialog);
					if (withDialog) {
						dialog?.vm.$emit("confirm", false);
						await flushPromises();
						dialog?.vm.$emit("after-leave");
						await flushPromises();
					}

					expect(dialog?.props("modelValue")).toBe(false);
					const focusedGroup = document.activeElement?.closest("[data-group-id]");
					expect(document.activeElement?.getAttribute("data-testid")).toBe("room-group-menu");
					expect(focusedGroup?.getAttribute("data-group-id")).toBe(groupA.id);
				}
			);

			it("returns focus to the room menu after cancelling the move dialog", async () => {
				await setup();

				sections()[0].vm.$emit("move-to-group", rooms[0]);
				await flushPromises();
				const dialog = wrapper?.findComponent(RoomMoveDialog);
				dialog?.vm.$emit("cancel");
				dialog?.vm.$emit("after-leave");
				await flushPromises();

				const focusedRoom = document.activeElement?.closest("[data-room-id]");
				expect(focusedRoom?.getAttribute("data-room-id")).toBe(rooms[0].id);
			});
		});

		it("does not save a rename that keeps the name", async () => {
			await setup();

			sections()[1].vm.$emit("rename");
			await flushPromises();
			wrapper?.findComponent(RoomGroupNameDialog).vm.$emit("submit", groupA.name);
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerUpdateGroup).not.toHaveBeenCalled();
			expect(wrapper?.findComponent(RoomGroupNameDialog).props("modelValue")).toBe(false);
		});

		it("deletes directly with visible feedback when confirmations are disabled", async () => {
			await setup({ confirmGroupDeletion: false });

			sections()[1].vm.$emit("delete");
			await flushPromises();

			expect(wrapper?.findComponent(RoomGroupDeleteDialog).props("modelValue")).toBe(false);
			expect(arrangementApi.roomArrangementControllerDeleteGroup).toHaveBeenCalledWith(groupA.id, {
				expectedRevision: 5,
			});
			expect(undoSnackbarText()).toBe("pages.rooms.groups.announce.deleted");
		});

		it("does not claim moved rooms when an empty group is deleted", async () => {
			await setup({ confirmGroupDeletion: false });

			sections()[2].vm.$emit("delete");
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerDeleteGroup).toHaveBeenCalledWith(groupB.id, {
				expectedRevision: 5,
			});
			expect(undoSnackbarText()).toBe("pages.rooms.groups.announce.deletedEmpty");
		});

		it("moves a group down via its menu and keeps the focus on the group's menu", async () => {
			await setup();

			sections()[1].vm.$emit("move-down");
			await flushPromises();

			expect(document.activeElement).toBe(
				wrapper?.get(`[data-group-id='${groupA.id}'] [data-testid='room-group-menu']`).element
			);

			expect(arrangementApi.roomArrangementControllerUpdateGroupOrder).toHaveBeenCalledWith({
				expectedRevision: 5,
				groupIds: [groupB.id, groupA.id],
				ungroupedIndex: 0,
			});
		});

		it("reorders groups after a completed group drag", async () => {
			await setup();
			const groupSortable = wrapper
				?.findAllComponents({ name: "Sortable" })
				.find((sortable) => sortable.classes().includes("room-group-list"));
			const item = wrapper?.get("[data-testid='room-group-1']").element;

			groupSortable?.vm.$emit("end", { item, oldIndex: 2, newIndex: 1 });
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerUpdateGroupOrder).toHaveBeenCalledTimes(1);
			expect(arrangementApi.roomArrangementControllerUpdateGroupOrder).toHaveBeenCalledWith({
				expectedRevision: 5,
				groupIds: [groupB.id, groupA.id],
				ungroupedIndex: 0,
			});
			expect(document.activeElement).toBe(
				wrapper?.get(`[data-group-id='${groupB.id}'] [data-testid='room-group-menu']`).element
			);
		});
	});

	describe("while a change is being saved", () => {
		const keepPending = () => new Promise<never>(() => undefined);

		it("ignores further group and room actions", async () => {
			await setup();
			arrangementApi.roomArrangementControllerUpdateGroup.mockReturnValue(keepPending());

			sections()[1].vm.$emit("toggle", true);
			await flushPromises();
			sections()[1].vm.$emit("delete");
			sections()[1].vm.$emit("move-down");
			sections()[1].vm.$emit("rename");
			sections()[0].vm.$emit("move-to-group", rooms[0]);
			await flushPromises();

			expect(sections()[1].props("disabled")).toBe(true);
			expect(wrapper?.findComponent(RoomGroupDeleteDialog).props("modelValue")).toBe(false);
			expect(wrapper?.findComponent(RoomMoveDialog).props("modelValue")).toBe(false);
			expect(wrapper?.findComponent(RoomGroupNameDialog).props("modelValue")).toBe(false);
			expect(arrangementApi.roomArrangementControllerUpdateGroup).toHaveBeenCalledTimes(1);
			expect(arrangementApi.roomArrangementControllerUpdateGroupOrder).not.toHaveBeenCalled();
		});

		it("disables the first-run hint, so dismissing it is not silently dropped", async () => {
			await setup({ groupingHintDismissed: false });
			arrangementApi.roomArrangementControllerUpdateGroup.mockReturnValue(keepPending());

			sections()[1].vm.$emit("toggle", true);
			await flushPromises();

			expect(wrapper?.findComponent(RoomGroupsOnboardingLine).props("disabled")).toBe(true);
		});

		it("keeps the delete dialog open and not dismissible until the request finished", async () => {
			await setup();
			arrangementApi.roomArrangementControllerDeleteGroup.mockReturnValue(keepPending());
			sections()[1].vm.$emit("delete");
			await flushPromises();
			const dialog = wrapper?.findComponent(RoomGroupDeleteDialog);

			dialog?.vm.$emit("confirm", false);
			await flushPromises();
			dialog?.vm.$emit("cancel");
			await flushPromises();

			expect(dialog?.props("modelValue")).toBe(true);
			expect(dialog?.props("isDeleting")).toBe(true);
			expect(dialog?.findComponent({ name: "SvsDialog" }).props("persistent")).toBe(true);
		});

		it("keeps the move dialog open and not dismissible until the request finished", async () => {
			await setup();
			arrangementApi.roomArrangementControllerMoveRoom.mockReturnValue(keepPending());
			sections()[0].vm.$emit("move-to-group", rooms[0]);
			await flushPromises();
			const dialog = wrapper?.findComponent(RoomMoveDialog);

			dialog?.vm.$emit("confirm", groupB.id);
			await flushPromises();
			dialog?.vm.$emit("cancel");
			await flushPromises();

			expect(dialog?.props("modelValue")).toBe(true);
			expect(dialog?.props("isMoving")).toBe(true);
			expect(dialog?.findComponent({ name: "SvsDialog" }).props("persistent")).toBe(true);
		});

		it("keeps the name dialog not dismissible while saving", async () => {
			await setup();
			arrangementApi.roomArrangementControllerCreateGroup.mockReturnValue(keepPending());
			wrapper?.vm.openCreateDialog();
			await flushPromises();
			const dialog = wrapper?.findComponent(RoomGroupNameDialog);

			dialog?.vm.$emit("submit", "Mathe");
			await flushPromises();
			dialog?.vm.$emit("cancel");
			await flushPromises();

			expect(dialog?.props("modelValue")).toBe(true);
			expect(dialog?.findComponent({ name: "SvsDialog" }).props("persistent")).toBe(true);
		});
	});

	describe("heading hierarchy", () => {
		it("renders room titles as h2 when no named group exists", async () => {
			await setup({ ungroupedRoomIds: rooms.map((room) => room.id), groups: [] });

			expect(wrapper?.find("[data-testid='room-group-title']").exists()).toBe(false);
			expect(wrapper?.findAll(".room-grid-item h2")).toHaveLength(3);
			expect(wrapper?.findAll(".room-grid-item h3")).toHaveLength(0);
		});

		it("renders room titles as h3 below the section headings when groups exist", async () => {
			await setup();

			expect(wrapper?.findAll("h2 [data-testid='room-group-title']")).toHaveLength(3);
			expect(wrapper?.findAll(".room-grid-item h3")).toHaveLength(3);
		});
	});

	describe("first-run guidance", () => {
		it("shows a hint with an add group action while no group exists and there are at least two rooms", async () => {
			await setup({ ungroupedRoomIds: rooms.map((room) => room.id), groups: [] });

			expect(wrapper?.find("[data-testid='room-groups-onboarding']").text()).toContain(
				"pages.rooms.groups.onboarding.text"
			);
			await wrapper?.get("[data-testid='room-groups-onboarding-add']").trigger("click");

			expect(wrapper?.findComponent(RoomGroupNameDialog).props("modelValue")).toBe(true);
		});

		it("keeps the hint once groups exist, until it is dismissed", async () => {
			await setup();
			expect(wrapper?.find("[data-testid='room-groups-onboarding']").exists()).toBe(true);

			await wrapper?.get("[data-testid='room-groups-onboarding-dismiss'] input").setValue(true);
			await flushPromises();
			expect(wrapper?.find("[data-testid='room-groups-onboarding']").exists()).toBe(false);
		});

		it("does not show the hint again on a later visit once it was dismissed", async () => {
			await setup({ groupingHintDismissed: true });

			expect(wrapper?.find("[data-testid='room-groups-onboarding']").exists()).toBe(false);
		});

		it("hides the hint with fewer than two rooms", async () => {
			rooms = rooms.slice(0, 1);
			await setup({ ungroupedRoomIds: [rooms[0].id], groups: [] });

			expect(wrapper?.find("[data-testid='room-groups-onboarding-add']").exists()).toBe(false);
		});
	});

	describe("selecting several rooms", () => {
		const startSelecting = async () => {
			wrapper?.vm.startSelection();
			await flushPromises();
		};

		const selectRoom = async (roomId: string) => {
			await wrapper?.get(`[data-room-id='${roomId}'] [data-testid='room-card-select'] input`).setValue(true);
		};

		it("moves the selected rooms with one request, ends the selection and offers undo", async () => {
			const { server } = await setup();
			await startSelecting();

			expect(wrapper?.findAll("[data-testid='room-card-select']")).toHaveLength(3);
			expect(wrapper?.find("[data-testid='room-card-menu']").exists()).toBe(false);
			await selectRoom(rooms[2].id);
			await selectRoom(rooms[0].id);
			expect(wrapper?.get("[data-testid='room-selection-bar']").text()).toContain("pages.rooms.groups.selection.count");

			await wrapper?.get("[data-testid='room-selection-move']").trigger("click");
			const dialog = wrapper?.findComponent(RoomMoveDialog);
			expect(dialog?.props("roomCount")).toBe(2);
			expect(dialog?.props("currentKey")).toBeUndefined();
			dialog?.vm.$emit("confirm", groupB.id);
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerMoveRooms).toHaveBeenCalledTimes(1);
			expect(arrangementApi.roomArrangementControllerMoveRooms).toHaveBeenCalledWith({
				expectedRevision: 5,
				roomIds: [rooms[0].id, rooms[2].id],
				targetGroupId: groupB.id,
			});
			expect(server.getState().groups[1].roomIds).toEqual([rooms[0].id, rooms[2].id]);
			expect(wrapper?.find("[data-testid='room-selection-start']").exists()).toBe(true);
			expect(undoSnackbarText()).toContain("pages.rooms.groups.undo.roomsMoved");
		});

		it("disables dragging while selecting", async () => {
			await setup();
			await startSelecting();

			expect(wrapper?.find(".room-grid-item.draggable").exists()).toBe(false);
		});

		it("ends the selection with Escape and with cancel", async () => {
			await setup();
			await startSelecting();

			document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
			await flushPromises();
			expect(wrapper?.find("[data-testid='room-selection-start']").exists()).toBe(true);

			wrapper?.vm.startSelection();
			await flushPromises();
			await wrapper?.get("[data-testid='room-selection-end']").trigger("click");
			expect(wrapper?.find("[data-testid='room-selection-start']").exists()).toBe(true);
		});

		it("disables all actions before a room is selected", async () => {
			withPermissions({ archiveRoom: true, deleteRoom: true });
			createTestEnvStore({ FEATURE_ROOM_ARCHIVE_ENABLED: true });
			await setup();
			wrapper?.vm.startSelection();
			await flushPromises();

			for (const testId of ["room-selection-move", "room-selection-archive", "room-selection-delete"]) {
				expect(isDisabled(testId)).toBe(true);
			}
		});
	});

	describe("ticket selection and ordering", () => {
		it("selects and clears rooms across all groups from the toolbar", async () => {
			await setup();
			await wrapper!.get("[data-testid='room-selection-start']").trigger("click");
			await wrapper!.get("[data-testid='room-selection-all'] input").setValue(true);
			expect(wrapper!.findAll(".room-grid-item--selected")).toHaveLength(3);
			await wrapper!.get("[data-testid='room-selection-all'] input").setValue(false);
			expect(wrapper!.findAll(".room-grid-item--selected")).toHaveLength(0);
			expect(isDisabled("room-selection-delete")).toBe(true);
		});
		it("does not enable deletion if any selected room is not owned", async () => {
			rooms[0].allowedOperations = { ...arrangeable, deleteRoom: true } as RoomItemResponseAllowedOperations;
			await setup();
			await wrapper!.get("[data-testid='room-selection-start']").trigger("click");
			await wrapper!.get(`[data-room-id='${rooms[0].id}'] input`).setValue(true);
			expect(isDisabled("room-selection-delete")).toBe(false);
			await wrapper!.get(`[data-room-id='${rooms[1].id}'] input`).setValue(true);
			expect(isDisabled("room-selection-delete")).toBe(true);
			expect(wrapper!.get("[data-testid='room-selection-hint']").text()).toBe("pages.rooms.groups.selection.ownerHint");
		});
		it("restores persisted ungrouped position and collapse state", async () => {
			await setup({ ungroupedIndex: 1, ungroupedCollapsed: true });
			expect(sections().map((section) => section.props("group")?.id)).toEqual([groupA.id, "ungrouped", groupB.id]);
			expect(
				wrapper!
					.get("[data-testid='room-group-ungrouped'] [data-testid='room-group-toggle']")
					.attributes("aria-expanded")
			).toBe("false");
		});
		it("moves a group above ungrouped in one revision-checked request", async () => {
			await setup();
			sections()[1].vm.$emit("move-up");
			await flushPromises();
			expect(arrangementApi.roomArrangementControllerUpdateGroupOrder).toHaveBeenCalledWith({
				expectedRevision: 5,
				groupIds: [groupA.id, groupB.id],
				ungroupedIndex: 1,
			});
		});
	});

	describe("bulk action safety", () => {
		it("deletes the selection once confirmed: the rooms disappear and the notification offers undo", async () => {
			withPermissions({ deleteRoom: true });
			await setup();
			// The store deletes through the API; the requests are only sent once the deletion is decided.
			const remove = roomApi.roomControllerDeleteRoom.mockResolvedValue(mockApiResponse({ data: undefined }));
			await selectAllRooms();

			await wrapper!.get("[data-testid='room-selection-delete']").trigger("click");
			await flushPromises();
			expect(roomDeleteDialogText("room-delete-confirm")).toBe("pages.rooms.deleteDialog.confirm");
			await answerRoomDeleteDialog(true);

			expect(wrapper!.findAll(".room-grid-item")).toHaveLength(0);
			expect(remove).not.toHaveBeenCalled();
			const [notification] = useNotificationStore().notifierItems;
			expect(notification.text).toContain("3");
			expect(notification.action).toBeDefined();
			expect(notification.autoClose).toBe(false);

			// Closing the notification deletes at once instead of after the delay.
			notification.onClose?.();
			await flushPromises();
			expect(remove).toHaveBeenCalledTimes(3);
		});

		it("keeps the selection and deletes nothing when the deletion is not confirmed", async () => {
			withPermissions({ deleteRoom: true });
			await setup();
			const remove = roomApi.roomControllerDeleteRoom;
			await selectAllRooms();

			await wrapper!.get("[data-testid='room-selection-delete']").trigger("click");
			await flushPromises();
			await answerRoomDeleteDialog(false);

			expect(wrapper!.findAll(".room-grid-item")).toHaveLength(3);
			expect(wrapper!.findAll(".room-grid-item--selected")).toHaveLength(3);
			expect(useNotificationStore().notifierItems).toHaveLength(0);
			expect(remove).not.toHaveBeenCalled();
		});

		it("brings deleted rooms back in place with undo and deletes nothing", async () => {
			withPermissions({ deleteRoom: true });
			await setup();
			const remove = roomApi.roomControllerDeleteRoom;
			const idsInOrder = () => wrapper!.findAll(".room-grid-item").map((card) => card.attributes("data-room-id"));
			const before = idsInOrder();
			await selectAllRooms();
			await wrapper!.get("[data-testid='room-selection-delete']").trigger("click");
			await flushPromises();
			await answerRoomDeleteDialog(true);

			await useNotificationStore().notifierItems[0].action?.handler();
			await flushPromises();

			expect(idsInOrder()).toEqual(before);
			expect(remove).not.toHaveBeenCalled();
		});

		it("archives the selection, keeps failed rooms selected and shows one summary", async () => {
			createTestEnvStore({ FEATURE_ROOM_ARCHIVE_ENABLED: true });
			withPermissions({ archiveRoom: true, deleteRoom: true });
			await setup();
			const archive = vi
				.spyOn(useRoomStore(), "archiveRoom")
				.mockResolvedValueOnce({ success: false } as never)
				.mockResolvedValue({ success: true } as never);
			await selectAllRooms();

			await wrapper!.get("[data-testid='room-selection-archive']").trigger("click");
			await flushPromises();

			expect(askDeletion).not.toHaveBeenCalled();
			expect(archive).toHaveBeenCalledTimes(3);
			expect(archive).toHaveBeenCalledWith(expect.any(String), { silent: true });
			expect(wrapper!.findAll(".room-grid-item--selected")).toHaveLength(1);
			expect(useNotificationStore().notifierItems.map((item) => item.text)).toEqual([
				"pages.rooms.groups.selection.archivedPartial",
			]);
			expect(isDisabled("room-selection-archive")).toBe(false);
		});

		it("offers to undo the archived part of a partly failed bulk archive", async () => {
			createTestEnvStore({ FEATURE_ROOM_ARCHIVE_ENABLED: true });
			withPermissions({ archiveRoom: true, deleteRoom: true });
			await setup();
			vi.spyOn(useRoomStore(), "archiveRoom")
				.mockResolvedValueOnce({ success: false } as never)
				.mockResolvedValue({ success: true } as never);
			const unarchive = vi.spyOn(useRoomStore(), "unarchiveRoom").mockResolvedValue({ success: true } as never);
			await selectAllRooms();

			await wrapper!.get("[data-testid='room-selection-archive']").trigger("click");
			await flushPromises();

			const [notification] = useNotificationStore().notifierItems;
			expect(notification.status).toBe("warning");
			expect(notification.action?.text).toBe("common.actions.undo");
			await notification.action?.handler();
			await flushPromises();
			// Only the two rooms that were archived are restored.
			expect(unarchive).toHaveBeenCalledTimes(2);
			expect(unarchive).not.toHaveBeenCalledWith(rooms[0].id, expect.anything());
		});

		it("returns to the list toolbar right after deleting the selection", async () => {
			withPermissions({ deleteRoom: true });
			await setup();
			await wrapper!.get("[data-testid='room-selection-start']").trigger("click");
			await wrapper!.get(`[data-room-id='${rooms[1].id}'] [data-testid='room-card-select'] input`).setValue(true);

			await wrapper!.get("[data-testid='room-selection-delete']").trigger("click");
			await flushPromises();
			await answerRoomDeleteDialog(true);

			expect(wrapper!.find("[data-testid='room-selection-count']").exists()).toBe(false);
			expect(document.activeElement).toBe(wrapper!.get("[data-testid='room-selection-start']").element);
		});

		describe("dragging selected rooms", () => {
			// The section under the pointer takes the selected rooms; jsdom has no layout, so it is looked up here.
			const dragSelectionOnto = async (targetKey: string | undefined) => {
				const target = targetKey
					? document.querySelector<HTMLElement>(`[data-drop-section-key='${targetKey}'] h2`)
					: document.body;
				document.elementFromPoint = vi.fn().mockReturnValue(target);
				sections()[0].vm.$emit("drag-start");
				await flushPromises();
				document.dispatchEvent(new MouseEvent("mousemove", { clientX: 10, clientY: 10 }));
				await flushPromises();
			};
			const dropSelection = async () => {
				sections()[0].vm.$emit("drag-end");
				await flushPromises();
			};

			beforeEach(async () => {
				await setup();
				await wrapper!.get("[data-testid='room-selection-start']").trigger("click");
				await wrapper!.get("[data-testid='room-selection-all'] input").setValue(true);
			});

			afterEach(() => {
				Reflect.deleteProperty(document, "elementFromPoint");
			});

			it("highlights the section under the pointer and moves the whole selection into it", async () => {
				await dragSelectionOnto(groupB.id);

				expect(wrapper!.find(`[data-drop-section-key='${groupB.id}']`).classes()).toContain(
					"room-group-section--drop-target"
				);
				expect(wrapper!.get("[data-testid='room-grouped-overview']").classes()).toContain(
					"room-grouped-overview--dragging-selection"
				);

				await dropSelection();
				expect(arrangementApi.roomArrangementControllerMoveRooms).toHaveBeenCalledWith({
					expectedRevision: 5,
					roomIds: rooms.map((room) => room.id),
					targetGroupId: groupB.id,
				});
				expect(arrangementApi.roomArrangementControllerMoveRoom).not.toHaveBeenCalled();
			});

			it("moves a mixed selection into a section some of the rooms are in", async () => {
				await dragSelectionOnto(groupA.id);
				await dropSelection();

				expect(arrangementApi.roomArrangementControllerMoveRooms).toHaveBeenCalledWith({
					expectedRevision: 5,
					roomIds: rooms.map((room) => room.id),
					targetGroupId: groupA.id,
				});
			});

			it("moves nothing when the rooms are dropped outside of any section", async () => {
				await dragSelectionOnto(undefined);
				await dropSelection();

				expect(arrangementApi.roomArrangementControllerMoveRooms).not.toHaveBeenCalled();
				expect(wrapper!.find(".room-group-section--drop-target").exists()).toBe(false);
			});

			it("ignores the position Sortable reports for selected rooms", async () => {
				sections()[0].vm.$emit("drop", {
					roomId: rooms[0].id,
					fromKey: "ungrouped",
					toKey: groupB.id,
					oldIndex: 0,
					newIndex: 0,
				});
				await flushPromises();

				expect(arrangementApi.roomArrangementControllerMoveRooms).not.toHaveBeenCalled();
				expect(arrangementApi.roomArrangementControllerMoveRoom).not.toHaveBeenCalled();
			});
		});
	});

	describe("undo", () => {
		const clickUndo = async () => {
			await undoNotification()?.action?.handler();
			await flushPromises();
		};

		it("moves a room back to its original place", async () => {
			const { server } = await setup();
			sections()[1].vm.$emit("move-to-group", rooms[1]);
			await flushPromises();
			wrapper?.findComponent(RoomMoveDialog).vm.$emit("confirm", groupB.id);
			await flushPromises();
			expect(server.getState().groups[1].roomIds).toEqual([rooms[1].id]);

			await clickUndo();

			expect(server.getState().groups[0].roomIds).toEqual([rooms[1].id, rooms[2].id]);
			expect(server.getState().groups[1].roomIds).toEqual([]);
			expect(useRoomArrangementStore().isUndoOffered).toBe(false);
		});

		it("offers undo after a keyboard reorder", async () => {
			await setup();

			sections()[1].vm.$emit("drop", {
				roomId: rooms[1].id,
				fromKey: groupA.id,
				toKey: groupA.id,
				oldIndex: 0,
				newIndex: 1,
			});
			await flushPromises();

			expect(undoSnackbarText()).toContain("pages.rooms.groups.announce.roomReordered");
		});

		it("restores a deleted group at its position with its rooms", async () => {
			const { server } = await setup({
				groups: [
					{ ...groupA, roomIds: rooms.slice(1).map((room) => room.id) },
					{ ...groupB, roomIds: [] },
				],
			});
			sections()[1].vm.$emit("delete");
			await flushPromises();
			wrapper?.findComponent(RoomGroupDeleteDialog).vm.$emit("confirm", false);
			await flushPromises();
			expect(server.getState().groups.map((g) => g.name)).toEqual(["Deutsch"]);

			await clickUndo();

			expect(server.getState().groups.map((g) => g.name)).toEqual(["Informatik", "Deutsch"]);
			expect(server.getState().groups[0].roomIds).toEqual(rooms.slice(1).map((room) => room.id));
			expect(server.getState().ungroupedRoomIds).toEqual([rooms[0].id]);
		});
	});

	describe("collapse toggles while a change is saved", () => {
		it("shows the toggle result at once and persists it afterwards", async () => {
			await setup();
			let resolveOrder: () => void = () => undefined;
			const orderImplementation = arrangementApi.roomArrangementControllerUpdateGroupOrder.getMockImplementation();
			arrangementApi.roomArrangementControllerUpdateGroupOrder.mockImplementationOnce(
				(body) =>
					new Promise((resolve) => {
						resolveOrder = () => orderImplementation && resolve(orderImplementation(body));
					})
			);

			sections()[1].vm.$emit("move-down");
			await flushPromises();
			await wrapper?.get(`[data-group-id='${groupB.id}'] [data-testid='room-group-toggle']`).trigger("click");
			await flushPromises();

			expect(
				wrapper?.get(`[data-group-id='${groupB.id}'] [data-testid='room-group-toggle']`).attributes("aria-expanded")
			).toBe("false");
			expect(arrangementApi.roomArrangementControllerUpdateGroup).not.toHaveBeenCalled();

			resolveOrder();
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerUpdateGroup).toHaveBeenCalledWith(groupB.id, {
				expectedRevision: 6,
				collapsed: true,
			});
		});
	});

	describe("focus targets", () => {
		it("scrolls to a newly created group, highlights it and focuses its accordion button", async () => {
			await setup();
			wrapper?.vm.openCreateDialog();
			await flushPromises();

			wrapper?.findComponent(RoomGroupNameDialog).vm.$emit("submit", "Mathe");
			await flushPromises();

			expect(document.activeElement?.getAttribute("data-testid")).toBe("room-group-toggle");
			expect(document.activeElement?.querySelector("[data-testid='room-group-title']")?.textContent).toBe("Mathe");
			const section = document.activeElement?.closest("section");
			expect(section?.classList).toContain("room-group-section--new");
			expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "center" }));
		});

		it("focuses the accordion button of the neighbouring group after a delete", async () => {
			await setup({ confirmGroupDeletion: false });

			sections()[1].vm.$emit("delete");
			await flushPromises();

			expect(document.activeElement?.closest("[data-group-id]")?.getAttribute("data-group-id")).toBe(groupB.id);
			expect(document.activeElement?.getAttribute("data-testid")).toBe("room-group-toggle");
		});
	});

	describe("first-run hint and selection mode", () => {
		it("uses the standard information alert for the first-run hint", async () => {
			await setup({ ungroupedRoomIds: rooms.map((room) => room.id), groups: [] });

			const hint = wrapper?.get("[data-testid='room-groups-onboarding']");
			expect(hint?.attributes("role")).toBe("note");
			expect(hint?.classes()).toContain("v-alert");
		});

		it("dismisses the first-run hint for good and moves focus to starting the selection", async () => {
			await setup({ ungroupedRoomIds: rooms.map((room) => room.id), groups: [] });

			await wrapper?.get("[data-testid='room-groups-onboarding-dismiss'] input").setValue(true);
			await flushPromises();

			expect(wrapper?.find("[data-testid='room-groups-onboarding']").exists()).toBe(false);
			expect(useRoomArrangementStore().isOnboardingDismissed).toBe(true);
			expect(document.activeElement?.getAttribute("data-testid")).toBe("room-selection-start");
		});

		it("reports the selection mode so the page can hide covering controls", async () => {
			await setup();

			wrapper?.vm.startSelection();
			await flushPromises();
			await wrapper?.get("[data-testid='room-selection-end']").trigger("click");
			await flushPromises();

			expect(wrapper?.emitted("selection-change")).toEqual([[true], [false]]);
		});

		it("toggles a room when its card body is clicked while selecting", async () => {
			await setup();
			wrapper?.vm.startSelection();
			await flushPromises();

			await wrapper?.get(`[data-room-id='${rooms[0].id}'] .v-card-item`).trigger("click");

			expect(wrapper?.get("[data-testid='room-selection-count']").text()).toBe("pages.rooms.groups.selection.count");
			expect(wrapper?.get(`[data-room-id='${rooms[0].id}']`).classes()).toContain("room-grid-item--selected");
		});
	});

	describe("first-run guidance and selection hints", () => {
		const setWindowWidth = (width: number) =>
			Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });

		afterEach(() => setWindowWidth(1024));

		it("shows the first-run guidance above the rooms", async () => {
			await setup({ ungroupedRoomIds: rooms.map((room) => room.id), groups: [] });

			const hint = wrapper?.get("[data-testid='room-groups-onboarding']");
			expect(hint?.get(".room-groups-onboarding-text").classes()).toEqual(
				expect.arrayContaining(["text-body-2", "text-medium-emphasis"])
			);
			expect(hint?.get("[data-testid='room-groups-onboarding-add']").attributes("style")).toContain("min-height: 44px");
			const order = wrapper?.findAll("[data-testid='room-groups-onboarding'], [data-testid='room-group-list']");
			expect(order?.[0].attributes("data-testid")).toBe("room-groups-onboarding");
		});

		it("keeps the first-run hint above the rooms on phones", async () => {
			setWindowWidth(400);
			await setup({ ungroupedRoomIds: rooms.map((room) => room.id), groups: [] });

			const order = wrapper?.findAll("[data-testid='room-groups-onboarding'], [data-testid='room-group-list']");
			expect(order?.map((element) => element.attributes("data-testid"))).toEqual([
				"room-groups-onboarding",
				"room-group-list",
			]);
		});

		it("selects all arrangeable rooms of a section and reports the selection so the page disables adding groups", async () => {
			await setup();
			wrapper?.vm.startSelection();
			await flushPromises();

			await wrapper?.get("[data-testid='room-group-0'] [data-testid='room-group-select-all'] input").setValue(true);

			expect(wrapper?.get("[data-testid='room-selection-move']").attributes("disabled")).toBeUndefined();
			expect(wrapper?.findAll(".room-grid-item--selected")).toHaveLength(2);
			expect(wrapper?.emitted("selection-change")?.at(-1)).toEqual([true]);
		});

		it("shows a hint only when something blocks an action", async () => {
			rooms.forEach((room) => {
				room.allowedOperations = { ...arrangeable, archiveRoom: true, deleteRoom: true };
			});
			await setup();
			wrapper?.vm.startSelection();
			await flushPromises();
			expect(wrapper?.find("[data-testid='room-selection-hint']").exists()).toBe(false);

			await wrapper!.get("[data-testid='room-selection-all'] input").setValue(true);
			expect(wrapper?.find("[data-testid='room-selection-hint']").exists()).toBe(false);
		});

		it("shows no selection hint on phones", async () => {
			setWindowWidth(400);
			rooms.forEach((room) => {
				room.allowedOperations = { ...arrangeable, archiveRoom: true, deleteRoom: true };
			});
			await setup();
			wrapper?.vm.startSelection();
			await flushPromises();

			await wrapper!.get("[data-testid='room-selection-all'] input").setValue(true);
			expect(wrapper?.find("[data-testid='room-selection-hint']").exists()).toBe(false);
			expect(wrapper?.find("[data-testid='room-selection-band']").exists()).toBe(true);
		});
	});

	describe("focus after the create dialog closes", () => {
		const cancelNameDialog = async () => {
			const dialog = wrapper?.findComponent(RoomGroupNameDialog);
			dialog?.vm.$emit("cancel");
			dialog?.vm.$emit("after-leave");
			await flushPromises();
		};

		it("returns focus to the onboarding button that opened the create dialog", async () => {
			await setup({ ungroupedRoomIds: rooms.map((room) => room.id), groups: [] });
			await wrapper?.get("[data-testid='room-groups-onboarding-add']").trigger("click");

			await cancelNameDialog();

			expect(document.activeElement?.getAttribute("data-testid")).toBe("room-groups-onboarding-add");
		});

		it("returns focus to a trigger outside of the overview", async () => {
			const trigger = document.createElement("button");
			trigger.dataset.testid = "rooms-menu";
			document.body.appendChild(trigger);
			await setup();

			wrapper?.vm.openCreateDialog("[data-testid='rooms-menu']");
			await flushPromises();
			await cancelNameDialog();

			expect(document.activeElement).toBe(trigger);
			trigger.remove();
		});
	});

	describe("group menu undo and first-run hint preferences", () => {
		it("offers undo after moving a group via its menu", async () => {
			const { server } = await setup();

			sections()[1].vm.$emit("move-down");
			await flushPromises();
			expect(undoSnackbarText()).toContain("pages.rooms.groups.announce.groupMoved");

			await undoNotification()?.action?.handler();
			await flushPromises();

			expect(server.getState().groups.map((g) => g.id)).toEqual([groupA.id, groupB.id]);
		});
	});

	describe("persisted hint dismissal", () => {
		it("saves the dismissal as a preference and hides the hint at once", async () => {
			const { server } = await setup({ ungroupedRoomIds: rooms.map((room) => room.id), groups: [] });

			await wrapper?.get("[data-testid='room-groups-onboarding-dismiss'] input").setValue(true);

			expect(wrapper?.find("[data-testid='room-groups-onboarding']").exists()).toBe(false);
			await flushPromises();
			expect(arrangementApi.roomArrangementControllerUpdatePreferences).toHaveBeenCalledWith({
				expectedRevision: 5,
				groupingHintDismissed: true,
			});
			expect(server.getState().groupingHintDismissed).toBe(true);
		});

		it("shows the hint again when saving the dismissal fails", async () => {
			await setup({ ungroupedRoomIds: rooms.map((room) => room.id), groups: [] });
			arrangementApi.roomArrangementControllerUpdatePreferences.mockRejectedValue(
				new AxiosError("Forbidden", "ERR_BAD_REQUEST", undefined, undefined, {
					status: 403,
					statusText: "",
					headers: {},
					config: { headers: new AxiosHeaders() },
					data: { code: 403, type: "FORBIDDEN", title: "", message: "" },
				})
			);

			await wrapper?.get("[data-testid='room-groups-onboarding-dismiss'] input").setValue(true);
			await flushPromises();

			expect(wrapper?.find("[data-testid='room-groups-onboarding']").exists()).toBe(true);
		});

		it("does not show the hint when it was dismissed before", async () => {
			await setup({ ungroupedRoomIds: rooms.map((room) => room.id), groups: [], groupingHintDismissed: true });

			expect(wrapper?.find("[data-testid='room-groups-onboarding']").exists()).toBe(false);
		});
	});

	describe("selection toolbar", () => {
		it("is not shown without any room", async () => {
			rooms = [];
			await setup({ ungroupedRoomIds: [], groups: [] });

			expect(wrapper?.find("[data-testid='room-selection-bar']").exists()).toBe(false);
		});

		it("shows the total number of rooms while not selecting", async () => {
			await setup();

			expect(wrapper?.get("[data-testid='room-selection-total']").text()).toBe("pages.rooms.groups.roomCount");
		});
	});

	describe("archiving and deleting a single room from its card", () => {
		const openCardAction = async (roomId: string, testId: string) => {
			await wrapper!.get(`[data-room-id='${roomId}'] [data-testid='room-card-menu']`).trigger("click");
			clickInDocument(`[data-testid='${testId}']`);
			await flushPromises();
		};

		it("deletes a room from its card once confirmed and offers undo", async () => {
			withPermissions({ deleteRoom: true });
			await setup();
			const remove = roomApi.roomControllerDeleteRoom.mockResolvedValue(mockApiResponse({ data: undefined }));

			await openCardAction(rooms[1].id, "room-card-menu-delete");
			expect(wrapper!.find(`[data-room-id='${rooms[1].id}']`).exists()).toBe(true);
			expect(roomDeleteDialogText("room-delete-dialog-title")).toBe("pages.rooms.deleteDialog.title");
			await answerRoomDeleteDialog(true);

			expect(wrapper!.find(`[data-room-id='${rooms[1].id}']`).exists()).toBe(false);
			const [notification] = useNotificationStore().notifierItems;
			expect(notification.text).toContain(rooms[1].name);
			expect(notification.action).toBeDefined();

			notification.onClose?.();
			await flushPromises();
			expect(remove).toHaveBeenCalledWith(rooms[1].id);
		});

		it("keeps a room whose deletion is not confirmed", async () => {
			withPermissions({ deleteRoom: true });
			await setup();
			const remove = roomApi.roomControllerDeleteRoom;

			await openCardAction(rooms[1].id, "room-card-menu-delete");
			await answerRoomDeleteDialog(false);

			expect(wrapper!.find(`[data-room-id='${rooms[1].id}']`).exists()).toBe(true);
			expect(useNotificationStore().notifierItems).toHaveLength(0);
			expect(remove).not.toHaveBeenCalled();
		});

		it("keeps a room whose deletion is undone and focuses it again", async () => {
			withPermissions({ deleteRoom: true });
			await setup();
			const remove = roomApi.roomControllerDeleteRoom;

			await openCardAction(rooms[1].id, "room-card-menu-delete");
			await answerRoomDeleteDialog(true);
			await useNotificationStore().notifierItems[0].action?.handler();
			await flushPromises();

			expect(remove).not.toHaveBeenCalled();
			expect(wrapper!.find(`[data-room-id='${rooms[1].id}']`).exists()).toBe(true);
			expect(document.activeElement?.closest("[data-room-id]")?.getAttribute("data-room-id")).toBe(rooms[1].id);
		});

		it("archives a room with the message and undo of the room page", async () => {
			createTestEnvStore({ FEATURE_ROOM_ARCHIVE_ENABLED: true });
			withPermissions({ archiveRoom: true });
			await setup();
			vi.spyOn(useRoomStore(), "archiveRoom").mockResolvedValue({ success: true } as never);
			const unarchive = vi.spyOn(useRoomStore(), "unarchiveRoom").mockResolvedValue({ success: true } as never);

			await openCardAction(rooms[1].id, "room-card-menu-archive");

			expect(askDeletionForItem).not.toHaveBeenCalled();
			const notification = useNotificationStore().notifierItems.find((item) => item.action !== undefined);
			expect(notification?.text).toBe("pages.rooms.archive.success");
			await notification?.action?.handler();
			expect(unarchive).toHaveBeenCalledWith(rooms[1].id);
		});
	});

	describe("ungrouped section", () => {
		it("is hidden while empty and shown as a drop target while a room is dragged", async () => {
			await setup({ ungroupedRoomIds: [], groups: [{ ...groupA, roomIds: rooms.map((room) => room.id) }] });
			expect(wrapper?.find("[data-testid='room-group-ungrouped']").exists()).toBe(false);

			sections()[0].vm.$emit("drag-start");
			await flushPromises();
			expect(wrapper?.find("[data-testid='room-group-ungrouped']").exists()).toBe(true);

			sections()[0].vm.$emit("drag-end");
			await flushPromises();
			expect(wrapper?.find("[data-testid='room-group-ungrouped']").exists()).toBe(false);
		});

		it("saves its collapsed state as a preference", async () => {
			await setup();

			await wrapper!.get("[data-testid='room-group-ungrouped'] [data-testid='room-group-toggle']").trigger("click");
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerUpdatePreferences).toHaveBeenCalledWith({
				expectedRevision: 5,
				ungroupedCollapsed: true,
			});
			expect(
				wrapper!
					.get("[data-testid='room-group-ungrouped'] [data-testid='room-group-toggle']")
					.attributes("aria-expanded")
			).toBe("false");
		});

		it("keeps its saved place when it is hidden and a group is moved", async () => {
			await setup({
				ungroupedRoomIds: [],
				ungroupedIndex: 1,
				groups: [
					{ ...groupA, roomIds: rooms.map((room) => room.id) },
					{ ...groupB, roomIds: [] },
				],
			});

			sections()[0].vm.$emit("move-down");
			await flushPromises();

			expect(arrangementApi.roomArrangementControllerUpdateGroupOrder).toHaveBeenCalledWith({
				expectedRevision: 5,
				groupIds: [groupB.id, groupA.id],
				ungroupedIndex: 0,
			});
		});
	});

	describe("undo notification", () => {
		const moveRoomLater = async () => {
			sections()[1].vm.$emit("drop", {
				roomId: rooms[1].id,
				fromKey: groupA.id,
				toKey: groupA.id,
				oldIndex: 0,
				newIndex: 1,
			});
			await flushPromises();
		};

		it("stays until it is used, closed or replaced", async () => {
			await setup();
			await moveRoomLater();

			expect(undoNotification()?.autoClose).toBe(false);
		});

		it("is removed and the undo offer ends when the overview is left", async () => {
			await setup();
			await moveRoomLater();
			expect(undoNotification()).toBeDefined();

			wrapper?.unmount();
			wrapper = undefined;

			expect(undoNotification()).toBeUndefined();
			expect(useRoomArrangementStore().isUndoOffered).toBe(false);
		});

		it("focuses the restored room's menu after undo", async () => {
			await setup();
			await moveRoomLater();

			await undoNotification()?.action?.handler();
			await flushPromises();

			expect(document.activeElement).toBe(
				wrapper?.get(`[data-room-id='${rooms[1].id}'] [data-testid='room-card-menu']`).element
			);
		});

		it("focuses the restored group's heading after undoing a delete", async () => {
			await setup({ confirmGroupDeletion: false });
			sections()[1].vm.$emit("delete");
			await flushPromises();

			await undoNotification()?.action?.handler();
			await flushPromises();

			expect(document.activeElement?.getAttribute("data-testid")).toBe("room-group-toggle");
			expect(document.activeElement?.textContent).toContain(groupA.name);
		});
	});
	describe("multi-select redesign", () => {
		const startSelecting = async () => {
			wrapper?.vm.startSelection();
			await flushPromises();
		};
		const selectRoom = async (roomId: string) => {
			await wrapper?.get(`[data-room-id='${roomId}'] [data-testid='room-card-select'] input`).setValue(true);
		};
		const openBulkMove = async (...roomIds: string[]) => {
			await startSelecting();
			for (const id of roomIds) await selectRoom(id);
			await wrapper!.get("[data-testid='room-selection-move']").trigger("click");
			await flushPromises();
			return wrapper!.findComponent(RoomMoveDialog);
		};
		const badRequest = () =>
			new AxiosError("Bad Request", "ERR_BAD_REQUEST", undefined, undefined, {
				status: 400,
				statusText: "",
				headers: {},
				config: { headers: new AxiosHeaders() },
				data: { code: 400, type: "BAD_REQUEST", title: "", message: "", details: {} },
			});
		const conflict = () =>
			new AxiosError("Conflict", "ERR_BAD_REQUEST", undefined, undefined, {
				status: 409,
				statusText: "",
				headers: {},
				config: { headers: new AxiosHeaders() },
				data: { code: 409, type: "CONFLICT", title: "", message: "", details: {} },
			});

		describe("moving into a new group", () => {
			const createInDialog = async (name: string) => {
				const dialog = wrapper!.findComponent(RoomMoveDialog);
				await dialog.findComponent({ name: "VRadioGroup" }).setValue("new-room-group");
				await flushPromises();
				const input = document.querySelector<HTMLInputElement>("[data-testid='room-move-new-group-name'] input")!;
				input.value = name;
				input.dispatchEvent(new Event("input"));
				await flushPromises();
				document.querySelector<HTMLElement>("[data-testid='room-move-dialog-confirm']")!.click();
				await flushPromises();
			};

			it("creates the group from the bulk move dialog and moves the selection into it", async () => {
				const { server } = await setup();
				await openBulkMove(rooms[0].id, rooms[1].id);

				await createInDialog("Physik");

				expect(arrangementApi.roomArrangementControllerCreateGroup).toHaveBeenCalledTimes(1);
				const created = server.getState().groups.find((group) => group.name === "Physik");
				expect(arrangementApi.roomArrangementControllerMoveRooms).toHaveBeenCalledWith(
					expect.objectContaining({ roomIds: [rooms[0].id, rooms[1].id], targetGroupId: created?.id })
				);
				expect(created?.roomIds).toEqual([rooms[0].id, rooms[1].id]);
				expect(wrapper!.findComponent(RoomMoveDialog).props("modelValue")).toBe(false);
				expect(wrapper!.find("[data-testid='room-selection-start']").exists()).toBe(true);
				expect(undoSnackbarText()).toContain("pages.rooms.groups.undo.roomsMoved");
			});

			it("keeps the dialog open with the new group chosen when the move fails, and retries without creating again", async () => {
				await setup();
				await openBulkMove(rooms[0].id, rooms[1].id);
				arrangementApi.roomArrangementControllerMoveRooms.mockRejectedValueOnce(badRequest());

				await createInDialog("Physik");

				const dialog = wrapper!.findComponent(RoomMoveDialog);
				expect(dialog.props("modelValue")).toBe(true);
				expect(document.querySelector("[data-testid='room-move-created-not-moved']")).not.toBeNull();
				const createdTarget = dialog.props("targets").find((target) => target.label === "Physik");
				expect(dialog.findComponent({ name: "VRadioGroup" }).props("modelValue")).toBe(createdTarget?.key);

				document.querySelector<HTMLElement>("[data-testid='room-move-dialog-confirm']")!.click();
				await flushPromises();
				expect(arrangementApi.roomArrangementControllerCreateGroup).toHaveBeenCalledTimes(1);
				expect(arrangementApi.roomArrangementControllerMoveRooms).toHaveBeenCalledTimes(2);
				expect(dialog.props("modelValue")).toBe(false);
			});
		});

		describe("bulk move targets and feedback", () => {
			it("marks the common section of the selected rooms as their current location", async () => {
				await setup();
				const dialog = await openBulkMove(rooms[1].id, rooms[2].id);

				expect(dialog.props("currentKey")).toBe(groupA.id);
			});

			it("has no current location for rooms from different sections", async () => {
				await setup();
				const dialog = await openBulkMove(rooms[0].id, rooms[1].id);

				expect(dialog.props("currentKey")).toBeUndefined();
			});

			it("counts only the rooms that change their section in the notification", async () => {
				await setup({}, { messages: { "pages.rooms.groups.undo.roomsMoved": "{count} moved to {target}" } });
				const dialog = await openBulkMove(rooms[0].id, rooms[1].id);

				dialog.vm.$emit("confirm", groupA.id);
				await flushPromises();

				expect(undoSnackbarText()).toBe(`1 moved to ${groupA.name}`);
			});

			it("says when the rooms were moved into a collapsed group", async () => {
				await setup({
					groups: [
						{ ...groupA, roomIds: rooms.slice(1).map((room) => room.id) },
						{ ...groupB, roomIds: [], collapsed: true },
					],
				});
				const dialog = await openBulkMove(rooms[0].id, rooms[1].id);

				dialog.vm.$emit("confirm", groupB.id);
				await flushPromises();

				expect(undoSnackbarText()).toBe("pages.rooms.groups.notification.roomsMovedIntoCollapsed");
			});

			it("returns focus to the move button when a conflict closes the dialog", async () => {
				await setup();
				const dialog = await openBulkMove(rooms[0].id, rooms[1].id);
				arrangementApi.roomArrangementControllerMoveRooms.mockRejectedValueOnce(conflict());

				dialog.vm.$emit("confirm", groupB.id);
				await flushPromises();
				expect(dialog.props("modelValue")).toBe(false);
				dialog.vm.$emit("after-leave");
				await flushPromises();

				expect(document.activeElement?.getAttribute("data-testid")).toBe("room-selection-move");
			});

			it("returns focus to the room's menu when a conflict closes the single room dialog", async () => {
				await setup();
				sections()[0].vm.$emit("move-to-group", rooms[0]);
				await flushPromises();
				arrangementApi.roomArrangementControllerMoveRoom.mockRejectedValueOnce(conflict());
				const dialog = wrapper!.findComponent(RoomMoveDialog);

				dialog.vm.$emit("confirm", groupB.id);
				await flushPromises();
				dialog.vm.$emit("after-leave");
				await flushPromises();

				expect(document.activeElement?.closest("[data-room-id]")?.getAttribute("data-room-id")).toBe(rooms[0].id);
			});
		});

		describe("empty groups while selecting", () => {
			it("show their room count and a hint that does not refer to hidden menus", async () => {
				await setup();
				await startSelecting();

				const emptyGroup = wrapper!.get(`[data-group-id='${groupB.id}']`);
				expect(emptyGroup.find("[data-testid='room-group-count']").text()).toBe("pages.rooms.groups.roomCount");
				expect(emptyGroup.find("[data-testid='room-group-selected-count']").exists()).toBe(false);
				expect(emptyGroup.get("[data-testid='room-group-empty']").text()).toBe("pages.rooms.groups.emptySelecting");

				const filledGroup = wrapper!.get(`[data-group-id='${groupA.id}']`);
				expect(filledGroup.find("[data-testid='room-group-selected-count']").exists()).toBe(true);
			});
		});

		describe("undoing a bulk archive", () => {
			beforeEach(() => {
				createTestEnvStore({ FEATURE_ROOM_ARCHIVE_ENABLED: true });
				withPermissions({ archiveRoom: true, deleteRoom: true });
			});

			const archiveAll = async () => {
				await selectAllRooms();
				await wrapper!.get("[data-testid='room-selection-archive']").trigger("click");
				await flushPromises();
			};

			it("offers undo for the archived rooms and restores exactly those", async () => {
				await setup();
				vi.spyOn(useRoomStore(), "archiveRoom")
					.mockResolvedValueOnce({ success: true } as never)
					.mockResolvedValueOnce({ success: true } as never)
					.mockResolvedValueOnce({ success: true } as never);
				const unarchive = vi.spyOn(useRoomStore(), "unarchiveRoom").mockResolvedValue({ success: true } as never);
				await archiveAll();

				const notification = undoNotification();
				expect(notification?.text).toBe("pages.rooms.groups.selection.archived");
				expect(notification?.action?.text).toBe("common.actions.undo");
				const loads = arrangementApi.roomArrangementControllerGetArrangement.mock.calls.length;

				await notification?.action?.handler();
				await flushPromises();

				expect(unarchive.mock.calls).toEqual(rooms.map((room) => [room.id, { silent: true }]));
				expect(arrangementApi.roomArrangementControllerGetArrangement.mock.calls.length).toBeGreaterThan(loads);
				expect(useNotificationStore().notifierItems.map((item) => item.text)).toContain(
					"pages.rooms.archived.restore.success"
				);
			});

			it("reports rooms that could not be restored", async () => {
				await setup();
				vi.spyOn(useRoomStore(), "archiveRoom").mockResolvedValue({ success: true } as never);
				vi.spyOn(useRoomStore(), "unarchiveRoom")
					.mockResolvedValueOnce({ success: false } as never)
					.mockResolvedValue({ success: true } as never);
				await archiveAll();

				await undoNotification()?.action?.handler();
				await flushPromises();

				expect(useNotificationStore().notifierItems.map((item) => item.text)).toContain(
					"pages.rooms.archived.restore.partial"
				);
			});

			it("reports when no room could be restored", async () => {
				await setup();
				vi.spyOn(useRoomStore(), "archiveRoom").mockResolvedValue({ success: true } as never);
				vi.spyOn(useRoomStore(), "unarchiveRoom").mockResolvedValue({ success: false } as never);
				await archiveAll();

				await undoNotification()?.action?.handler();
				await flushPromises();

				expect(useNotificationStore().notifierItems.map((item) => item.text)).toContain(
					"pages.rooms.groups.selection.restoreFailed"
				);
			});
		});

		describe("undo notification placement and lifetime", () => {
			const moveRoomLater = async () => {
				sections()[1].vm.$emit("drop", {
					roomId: rooms[1].id,
					fromKey: groupA.id,
					toKey: groupA.id,
					oldIndex: 0,
					newIndex: 1,
				});
				await flushPromises();
			};

			it("moves focus to the moved room when the user closes it", async () => {
				await setup();
				await moveRoomLater();
				const notification = undoNotification()!;
				(document.activeElement as HTMLElement | null)?.blur();

				notification.onClose?.();
				await flushPromises();

				expect(document.activeElement).toBe(
					wrapper?.get(`[data-room-id='${rooms[1].id}'] [data-testid='room-card-menu']`).element
				);
			});

			it("keeps the focus on the moved room when undo fails", async () => {
				await setup();
				await moveRoomLater();
				const notification = undoNotification()!;
				arrangementApi.roomArrangementControllerMoveRoom.mockRejectedValueOnce(badRequest());
				useNotificationStore().removeNotifier(notification.id);
				(document.activeElement as HTMLElement | null)?.blur();

				await notification.action?.handler();
				await flushPromises();

				expect(document.activeElement).not.toBe(document.body);
				expect(document.activeElement?.closest("[data-room-id]")?.getAttribute("data-room-id")).toBe(rooms[1].id);
			});

			it("is closed by a mouse press elsewhere, but not inside the notifications or by touch", async () => {
				await setup();
				await moveRoomLater();
				const alerts = document.createElement("div");
				alerts.className = "alert-wrapper";
				document.body.appendChild(alerts);
				const press = (target: Element, pointerType: string) => {
					const event = new Event("pointerdown", { bubbles: true });
					Object.defineProperty(event, "pointerType", { value: pointerType });
					target.dispatchEvent(event);
				};

				press(alerts, "mouse");
				expect(undoNotification()).toBeDefined();
				// Touching starts scrolling, e.g. to look where the room went.
				press(document.body, "touch");
				expect(undoNotification()).toBeDefined();

				press(document.body, "mouse");
				expect(undoNotification()).toBeUndefined();
				// Closing it does not end the offer; only the notification is gone.
				expect(useRoomArrangementStore().isUndoOffered).toBe(true);
				alerts.remove();
			});

			it("is closed when selecting starts", async () => {
				await setup();
				await moveRoomLater();

				await startSelecting();

				expect(undoNotification()).toBeUndefined();
			});

			it("places notifications below the sticky toolbar while the overview is shown", async () => {
				await setup();
				expect(document.documentElement.style.getPropertyValue("--alert-wrapper-top")).toContain("--topbar-height");

				wrapper!.unmount();
				wrapper = undefined;
				expect(document.documentElement.style.getPropertyValue("--alert-wrapper-top")).toBe("");
			});
		});
	});
});
