import { BoardLayout } from "@/types/board/Board";
import { RoomBoardItem } from "@/types/room/Room";
import { ShareTokenParentType } from "@/types/sharing/Token";
import * as confirmDialogUtils from "@/utils/confirmation-dialog.utils";
import {
	createTestAppStore,
	createTestEnvStore,
	createTestRoomStore,
	mockComposable,
	mockedPiniaStoreTyping,
	roomArrangementResponseFactory,
	roomGroupResponseFactory,
	roomItemFactory,
} from "@@/tests/test-utils";
import { roomBoardGridItemFactory, roomFactory } from "@@/tests/test-utils/factory/room";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { BoardImportTargetType } from "@api-board-import";
import * as serverApi from "@api-server";
import { CopyElementType, CopyStatusEnum } from "@api-server";
import { useNotificationStore } from "@data-app";
import { RoomVariant, useRoomArrangementStore, useRoomDetailsStore } from "@data-room";
import { BoardImportDialog } from "@feature-board-import";
import { useCopyFlow } from "@feature-copy";
import { RoomBoardGrid, RoomMenu, RoomMoveDialog } from "@feature-room";
import { useShareFlow } from "@feature-share";
import { RoomDetailsPage } from "@page-room";
import { createTestingPinia } from "@pinia/testing";
import { EmptyState } from "@ui-empty-state";
import { DefaultWireframe } from "@ui-layout";
import { LeaveRoomProhibitedDialog, SelectBoardLayoutDialog } from "@ui-room-details";
import { flushPromises, VueWrapper } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";
import { createRouterMock, injectRouterMock } from "vue-router-mock";
import { VBreadcrumbsItem, VBtn, VCard, VFab } from "vuetify/components";

vi.mock("@feature-copy/copy-flow.composable");
vi.mock("@feature-share/share-flow.composable");
vi.mock("@data-room/Rooms.state");

describe("@pages/RoomsDetails.page.vue", () => {
	let useCopyFlowMock: Mocked<ReturnType<typeof useCopyFlow>>;
	let useShareFlowMock: Mocked<ReturnType<typeof useShareFlow>>;

	beforeEach(() => {
		vi.useFakeTimers();

		useCopyFlowMock = mockComposable(useCopyFlow, {});
		vi.mocked(useCopyFlow).mockReturnValue(useCopyFlowMock);

		useShareFlowMock = mockComposable(useShareFlow, {});
		vi.mocked(useShareFlow).mockReturnValue(useShareFlowMock);
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	const setup = (
		options?: Partial<{
			roomBoards: RoomBoardItem[];
			allowedOperations: Partial<serverApi.RoomItemResponseAllowedOperations> | undefined;
			isArchived: boolean;
			isGroupingEnabled: boolean;
			/** A loaded arrangement, built for the id of the room shown. */
			arrangement: (roomId: string) => Partial<serverApi.RoomArrangementResponse>;
			isBoardImportEnabled: boolean;
		}>
	) => {
		const { roomBoards } = {
			roomBoards: [],
			...options,
		};

		const room = roomFactory.build({
			allowedOperations: options?.allowedOperations,
			isArchived: options?.isArchived ?? false,
		});

		setActivePinia(createTestingPinia());
		const { roomStore } = createTestRoomStore([roomItemFactory.build({ id: room.id, name: room.name })]);
		createTestEnvStore({
			FEATURE_ROOM_GROUPING_ENABLED: options?.isGroupingEnabled ?? false,
			FEATURE_BOARD_IMPORT_ENABLED: options?.isBoardImportEnabled ?? false,
		});
		if (options?.arrangement) {
			const arrangement = roomArrangementResponseFactory.build(options.arrangement(room.id));
			useRoomArrangementStore().$patch({
				confirmed: arrangement,
				working: arrangement,
				arrangementStatus: "loaded",
				roomsStatus: "loaded",
			});
		}

		useRoomDetailsStore().$patch({
			isLoading: false,
			room,
			roomVariant: RoomVariant.ROOM,
			roomBoards,
		});

		createTestAppStore({ me: { user: { id: "user-id" }, roles: [{ id: "teacher", name: "teacher" }] } });

		const router = createRouterMock();
		injectRouterMock(router);

		const wrapper = mount(RoomDetailsPage, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
				stubs: { LeaveRoomProhibitedDialog: true, UseFocusTrap: true, RoomContentGrid: true },
			},
			props: {
				room,
			},
		});

		const roomDetailsStore = mockedPiniaStoreTyping(useRoomDetailsStore);
		roomDetailsStore.updateBoardVisibility.mockResolvedValue({ success: false, error: new Error("Any") });
		roomDetailsStore.deleteBoard.mockResolvedValue({ success: false });
		const arrangementStore = mockedPiniaStoreTyping(useRoomArrangementStore);

		return {
			wrapper,
			roomDetailsStore,
			arrangementStore,
			room,
			router,
			roomStore,
		};
	};

	describe("when page is mounted", () => {
		it("should set the page title", () => {
			const { room } = setup();

			expect(document.title).toContain(`${room.name} - ${"pages.roomDetails.title"}`);
		});

		it("should render empty state when no visible boards are found", () => {
			const { wrapper } = setup({
				roomBoards: [],
			});
			const emptyState = wrapper.findComponent(EmptyState);
			expect(emptyState.exists()).toBe(true);
			expect(emptyState.props("title")).toBe("pages.roomDetails.emptyState");
		});

		describe("and room is defined", () => {
			it("should render breadcrumbs with room name", () => {
				const { wrapper, room } = setup();

				const breadcrumbs = wrapper.getComponent({ name: "Breadcrumbs" });
				const breadcrumbItems = breadcrumbs.findAllComponents(VBreadcrumbsItem);

				expect(breadcrumbItems).toHaveLength(2);
				expect(breadcrumbItems[1].text()).toContain(room.name);
			});
		});

		describe("and the room is archived", () => {
			it("should render an additional breadcrumb linking to the archived rooms list", () => {
				const { wrapper, room } = setup({ isArchived: true });

				const breadcrumbs = wrapper.getComponent({ name: "Breadcrumbs" });
				const breadcrumbItems = breadcrumbs.findAllComponents(VBreadcrumbsItem);

				expect(breadcrumbItems).toHaveLength(3);
				expect(breadcrumbItems[0].text()).toBe("pages.rooms.title");
				expect(breadcrumbItems[1].text()).toBe("pages.rooms.archived.title");
				expect(breadcrumbItems[1].props("to")).toBe("/rooms/archive");
				expect(breadcrumbItems[2].text()).toContain(room.name);
			});

			it("should render an archived chip next to the title", () => {
				const { wrapper } = setup({ isArchived: true });

				const chip = wrapper.find("[data-testid='archived-room-chip']");
				expect(chip.exists()).toBe(true);
				expect(chip.text()).toBe("pages.rooms.archived.chip");
			});

			it("should render an info that the room is read-only", () => {
				const { wrapper } = setup({ isArchived: true });

				const info = wrapper.find("[data-testid='archived-room-info']");
				expect(info.exists()).toBe(true);
				expect(info.text()).toContain("pages.roomDetails.archived.info");
			});
		});

		describe("and the room is not archived", () => {
			it("should not render an archived chip", () => {
				const { wrapper } = setup({ isArchived: false });

				expect(wrapper.find("[data-testid='archived-room-chip']").exists()).toBe(false);
			});

			it("should not render the read-only info", () => {
				const { wrapper } = setup({ isArchived: false });

				expect(wrapper.find("[data-testid='archived-room-info']").exists()).toBe(false);
			});
		});
	});

	describe("when user deletes the room", () => {
		const deleteDialog = (wrapper: ReturnType<typeof setup>["wrapper"]) =>
			wrapper.getComponent({ name: "RoomDeleteDialog" });

		it("should ask with the room delete dialog when room grouping is enabled", async () => {
			const { wrapper, roomStore } = setup({
				allowedOperations: { accessRoom: true, deleteRoom: true },
				isGroupingEnabled: true,
			});

			await wrapper.getComponent({ name: "RoomMenu" }).vm.$emit("room:delete");
			await flushPromises();

			expect(deleteDialog(wrapper).props("modelValue")).toBe(true);
			expect(roomStore.scheduleDeletion).not.toHaveBeenCalled();
		});

		it("should keep the room when the room delete dialog is cancelled", async () => {
			const { wrapper, router, roomStore } = setup({
				allowedOperations: { accessRoom: true, deleteRoom: true },
				isGroupingEnabled: true,
			});

			await wrapper.getComponent({ name: "RoomMenu" }).vm.$emit("room:delete");
			await deleteDialog(wrapper).vm.$emit("cancel");
			await flushPromises();

			expect(deleteDialog(wrapper).props("modelValue")).toBe(false);
			expect(roomStore.scheduleDeletion).not.toHaveBeenCalled();
			expect(router.push).not.toHaveBeenCalled();
		});

		it("should schedule the undoable deletion once confirmed and reroute to the rooms overview page", async () => {
			const { wrapper, router, roomStore, room } = setup({
				allowedOperations: { accessRoom: true, deleteRoom: true },
				isGroupingEnabled: true,
			});
			roomStore.scheduleDeletion.mockResolvedValue({ undone: false, deleted: [room.id], failed: [], unknown: [] });

			await wrapper.getComponent({ name: "RoomMenu" }).vm.$emit("room:delete");
			await deleteDialog(wrapper).vm.$emit("confirm");
			await flushPromises();

			expect(roomStore.scheduleDeletion).toHaveBeenCalledWith([{ id: room.id, name: room.name }]);
			expect(roomStore.deleteRoom).not.toHaveBeenCalled();
			expect(router.push).toHaveBeenCalledWith({ name: "rooms" });
		});

		it("should delete the room at once without room grouping", async () => {
			const { wrapper, router, roomStore, room } = setup({
				allowedOperations: { accessRoom: true, deleteRoom: true },
				isGroupingEnabled: false,
			});

			await wrapper.getComponent({ name: "RoomMenu" }).vm.$emit("room:delete");
			await flushPromises();

			expect(roomStore.deleteRoom).toHaveBeenCalledWith(room.id);
			expect(roomStore.scheduleDeletion).not.toHaveBeenCalled();
			expect(router.push).toHaveBeenCalledWith({ name: "rooms" });
		});

		it("should return to the archive when an archived room is deleted", async () => {
			const { wrapper, router, roomStore } = setup({
				allowedOperations: { accessRoom: true, deleteRoom: true },
				isArchived: true,
				isGroupingEnabled: true,
			});
			roomStore.scheduleDeletion.mockResolvedValue({ undone: false, deleted: [], failed: [], unknown: [] });

			await wrapper.getComponent({ name: "RoomMenu" }).vm.$emit("room:delete");
			await deleteDialog(wrapper).vm.$emit("confirm");
			await flushPromises();

			expect(router.push).toHaveBeenCalledWith({ name: "rooms-archive" });
		});

		it("should not delete the room without permission", async () => {
			const { wrapper, router, roomStore } = setup({
				allowedOperations: { accessRoom: true, deleteRoom: false },
			});

			const menu = wrapper.getComponent({ name: "RoomMenu" });
			await menu.vm.$emit("room:delete");

			expect(roomStore.scheduleDeletion).not.toHaveBeenCalled();
			expect(router.push).not.toHaveBeenCalled();
		});
	});

	describe("when room grouping is enabled", () => {
		const groupA = roomGroupResponseFactory.build({ id: "a".repeat(24), name: "Informatik", roomIds: [] });
		const groupB = roomGroupResponseFactory.build({ id: "b".repeat(24), name: "Deutsch", roomIds: [] });

		// Groups A and B with the ungrouped section between them; the room is in the given section.
		const setupGrouped = (roomGroupId: string | null) =>
			setup({
				isGroupingEnabled: true,
				allowedOperations: { accessRoom: true, arrangeRooms: true },
				arrangement: (roomId) => ({
					revision: 3,
					ungroupedIndex: 1,
					ungroupedRoomIds: roomGroupId === null ? [roomId] : [],
					groups: [
						{ ...groupA, roomIds: roomGroupId === groupA.id ? [roomId] : [] },
						{ ...groupB, roomIds: roomGroupId === groupB.id ? [roomId] : [] },
					],
				}),
			});

		describe("and the room belongs to a room group", () => {
			it("should render a breadcrumb linking to the room group on the rooms page", () => {
				const { wrapper, room } = setupGrouped(groupA.id);

				const breadcrumbItems = wrapper.getComponent({ name: "Breadcrumbs" }).findAllComponents(VBreadcrumbsItem);

				expect(breadcrumbItems).toHaveLength(3);
				expect(breadcrumbItems[1].text()).toBe("Informatik");
				expect(breadcrumbItems[1].props("to")).toBe(`/rooms#room-group-${groupA.id}`);
				expect(breadcrumbItems[2].text()).toContain(room.name);
			});
		});

		describe("and the room is not grouped", () => {
			it("should not render a room group breadcrumb", () => {
				const { wrapper } = setupGrouped(null);

				expect(wrapper.getComponent({ name: "Breadcrumbs" }).findAllComponents(VBreadcrumbsItem)).toHaveLength(2);
			});
		});

		describe("and the arrangement is not loaded yet", () => {
			it("should load it without reporting failures on this page", () => {
				const { arrangementStore } = setup({ isGroupingEnabled: true });

				expect(arrangementStore.loadOverview).toHaveBeenCalledWith({ silent: true });
			});

			it("should not load it for an archived room", () => {
				const { arrangementStore } = setup({ isGroupingEnabled: true, isArchived: true });

				expect(arrangementStore.loadOverview).not.toHaveBeenCalled();
			});
		});

		describe("and the user moves the room", () => {
			const openMoveDialog = async (wrapper: VueWrapper) => {
				await wrapper.getComponent({ name: "RoomMenu" }).vm.$emit("room:move");
				await flushPromises();
				return wrapper.getComponent(RoomMoveDialog);
			};

			it("should offer all sections in page order", async () => {
				const { wrapper } = setupGrouped(groupA.id);

				const dialog = await openMoveDialog(wrapper);

				expect(dialog.props("modelValue")).toBe(true);
				expect(dialog.props("currentKey")).toBe(groupA.id);
				expect(dialog.props("targets")).toEqual([
					{ key: groupA.id, label: "Informatik", testId: "room-move-target-0" },
					{ key: "ungrouped", label: "pages.rooms.groups.ungrouped", testId: "room-move-target-ungrouped" },
					{ key: groupB.id, label: "Deutsch", testId: "room-move-target-1" },
				]);
			});

			it("should move the room via the arrangement store, close the dialog and confirm the move", async () => {
				const { wrapper, arrangementStore, room } = setupGrouped(groupA.id);
				arrangementStore.moveRoom.mockResolvedValue({
					success: true,
					arrangement: roomArrangementResponseFactory.build(),
				});
				const dialog = await openMoveDialog(wrapper);

				await dialog.vm.$emit("confirm", groupB.id);
				await flushPromises();

				expect(arrangementStore.moveRoom).toHaveBeenCalledWith({
					roomId: room.id,
					sourceGroupId: groupA.id,
					targetGroupId: groupB.id,
					beforeRoomId: null,
				});
				expect(dialog.props("modelValue")).toBe(false);
				expect(arrangementStore.dismissUndo).toHaveBeenCalled();
				expect(useNotificationStore().notify).toHaveBeenCalledWith(
					expect.objectContaining({ status: "success", text: "pages.rooms.groups.undo.roomMoved" })
				);
			});

			it.each(["uncertain", "stale"] as const)(
				"should close the dialog without a success message when the outcome is %s",
				async (failure) => {
					const { wrapper, arrangementStore } = setupGrouped(null);
					arrangementStore.moveRoom.mockResolvedValue({ success: false, failure });
					const dialog = await openMoveDialog(wrapper);

					await dialog.vm.$emit("confirm", groupA.id);
					await flushPromises();

					expect(dialog.props("modelValue")).toBe(false);
					expect(useNotificationStore().notify).not.toHaveBeenCalled();
				}
			);

			it("should create a new group inside the dialog and move the room into it", async () => {
				const { wrapper, arrangementStore, room } = setupGrouped(groupA.id);
				const groupC = roomGroupResponseFactory.build({ id: "c".repeat(24), name: "Physik", roomIds: [] });
				arrangementStore.createGroup.mockImplementation(async () => {
					const current = arrangementStore.confirmed!;
					const arrangement = { ...current, revision: current.revision + 1, groups: [...current.groups, groupC] };
					arrangementStore.$patch({ confirmed: arrangement, working: arrangement });
					return { success: true, arrangement, createdGroupId: groupC.id };
				});
				arrangementStore.moveRoom.mockResolvedValue({
					success: true,
					arrangement: roomArrangementResponseFactory.build(),
				});
				const dialog = await openMoveDialog(wrapper);

				await dialog.findComponent({ name: "VRadioGroup" }).setValue("new-room-group");
				await flushPromises();
				await dialog.findComponent({ name: "RoomGroupNameField" }).setValue("Physik");
				await dialog.findComponent({ name: "SvsDialog" }).vm.$emit("confirm");
				await flushPromises();

				expect(arrangementStore.createGroup).toHaveBeenCalledWith("Physik");
				expect(dialog.props("targets")).toContainEqual({
					key: groupC.id,
					label: "Physik",
					testId: "room-move-target-2",
				});
				expect(arrangementStore.moveRoom).toHaveBeenCalledWith({
					roomId: room.id,
					sourceGroupId: groupA.id,
					targetGroupId: groupC.id,
					beforeRoomId: null,
				});
				expect(dialog.props("modelValue")).toBe(false);
			});

			it("should keep the dialog open after creating a group when the move then fails", async () => {
				const { wrapper, arrangementStore } = setupGrouped(groupA.id);
				const groupC = roomGroupResponseFactory.build({ id: "c".repeat(24), name: "Physik", roomIds: [] });
				arrangementStore.createGroup.mockImplementation(async () => {
					const current = arrangementStore.confirmed!;
					const arrangement = { ...current, revision: current.revision + 1, groups: [...current.groups, groupC] };
					arrangementStore.$patch({ confirmed: arrangement, working: arrangement });
					return { success: true, arrangement, createdGroupId: groupC.id };
				});
				arrangementStore.moveRoom.mockResolvedValue({ success: false, failure: "rejected" });
				const dialog = await openMoveDialog(wrapper);

				await dialog.findComponent({ name: "VRadioGroup" }).setValue("new-room-group");
				await flushPromises();
				await dialog.findComponent({ name: "RoomGroupNameField" }).setValue("Physik");
				await dialog.findComponent({ name: "SvsDialog" }).vm.$emit("confirm");
				await flushPromises();

				expect(dialog.props("modelValue")).toBe(true);
				expect(dialog.findComponent({ name: "VRadioGroup" }).props("modelValue")).toBe(groupC.id);
				expect(document.querySelector("[data-testid='room-move-created-not-moved']")).not.toBeNull();
			});

			it("should keep the dialog open when the move is rejected", async () => {
				const { wrapper, arrangementStore } = setupGrouped(null);
				arrangementStore.moveRoom.mockResolvedValue({ success: false, failure: "rejected" });
				const dialog = await openMoveDialog(wrapper);

				await dialog.vm.$emit("confirm", groupA.id);
				await flushPromises();

				expect(dialog.props("modelValue")).toBe(true);
				expect(useNotificationStore().notify).not.toHaveBeenCalled();
			});
		});
	});

	describe("when user archives the room", () => {
		describe("and archiving succeeds", () => {
			it("should archive the room and stay on the room page", async () => {
				const { wrapper, router, roomStore, roomDetailsStore, room } = setup({
					allowedOperations: { accessRoom: true, archiveRoom: true },
				});
				roomStore.archiveRoom.mockResolvedValue({ success: true, result: undefined, error: undefined } as never);

				const menu = wrapper.getComponent({ name: "RoomMenu" });
				await menu.vm.$emit("room:archive");
				await flushPromises();

				expect(roomStore.archiveRoom).toHaveBeenCalledWith(room.id);
				expect(roomDetailsStore.fetchRoomAndBoards).toHaveBeenCalledWith(room.id);
				expect(router.push).not.toHaveBeenCalled();
			});

			it("should show a success notification offering to undo the archiving", async () => {
				const { wrapper, roomStore } = setup({
					allowedOperations: { accessRoom: true, archiveRoom: true },
				});
				roomStore.archiveRoom.mockResolvedValue({ success: true, result: undefined, error: undefined } as never);

				const menu = wrapper.getComponent({ name: "RoomMenu" });
				await menu.vm.$emit("room:archive");
				await flushPromises();

				expect(useNotificationStore().notify).toHaveBeenCalledWith(
					expect.objectContaining({
						text: "pages.rooms.archive.success",
						status: "success",
						action: expect.objectContaining({ text: "common.actions.undo" }),
					})
				);
			});

			it("should unarchive the room again when the undo action is triggered", async () => {
				const { wrapper, roomStore, roomDetailsStore, room } = setup({
					allowedOperations: { accessRoom: true, archiveRoom: true },
				});
				roomStore.archiveRoom.mockResolvedValue({ success: true, result: undefined, error: undefined } as never);
				roomStore.unarchiveRoom.mockResolvedValue({ success: true, result: undefined, error: undefined } as never);

				const menu = wrapper.getComponent({ name: "RoomMenu" });
				await menu.vm.$emit("room:archive");
				await flushPromises();

				roomDetailsStore.fetchRoomAndBoards.mockClear();
				const notifyMock = vi.mocked(useNotificationStore().notify);
				const [{ action }] = notifyMock.mock.calls[0];
				await action?.handler();

				expect(roomStore.unarchiveRoom).toHaveBeenCalledWith(room.id);
				expect(roomDetailsStore.fetchRoomAndBoards).toHaveBeenCalledWith(room.id);
			});
		});

		describe("and archiving fails", () => {
			it("should not navigate away or show a success notification", async () => {
				const { wrapper, router, roomStore } = setup({
					allowedOperations: { accessRoom: true, archiveRoom: true },
				});
				roomStore.archiveRoom.mockResolvedValue({ success: false, result: undefined, error: new Error("Any") });

				const menu = wrapper.getComponent({ name: "RoomMenu" });
				await menu.vm.$emit("room:archive");
				await flushPromises();

				expect(router.push).not.toHaveBeenCalled();
				expect(useNotificationStore().notify).not.toHaveBeenCalled();
			});
		});
	});

	describe("when user restores the room", () => {
		describe("and restoring succeeds", () => {
			it("should restore the room, show a success message and reload the room", async () => {
				const { wrapper, roomStore, roomDetailsStore, room } = setup({
					allowedOperations: { accessRoom: true, archiveRoom: true },
					isArchived: true,
				});
				roomStore.unarchiveRoom.mockResolvedValue({ success: true, result: undefined, error: undefined } as never);

				const menu = wrapper.getComponent({ name: "RoomMenu" });
				await menu.vm.$emit("room:unarchive");
				await flushPromises();

				expect(roomStore.unarchiveRoom).toHaveBeenCalledWith(room.id);
				expect(useNotificationStore().notify).toHaveBeenCalledWith(
					expect.objectContaining({ text: "pages.rooms.archived.restore.success", status: "success" })
				);
				expect(roomDetailsStore.fetchRoomAndBoards).toHaveBeenCalledWith(room.id);
			});
		});

		describe("and restoring fails", () => {
			it("should neither show a success message nor reload the room", async () => {
				const { wrapper, roomStore, roomDetailsStore } = setup({
					allowedOperations: { accessRoom: true, archiveRoom: true },
					isArchived: true,
				});
				roomStore.unarchiveRoom.mockResolvedValue({ success: false, result: undefined, error: new Error("Any") });

				const menu = wrapper.getComponent({ name: "RoomMenu" });
				await menu.vm.$emit("room:unarchive");
				await flushPromises();

				expect(useNotificationStore().notify).not.toHaveBeenCalled();
				expect(roomDetailsStore.fetchRoomAndBoards).not.toHaveBeenCalled();
			});
		});
	});

	describe("when using the menu", () => {
		describe("and user clicks on edit room", () => {
			it("should navigate to the edit room page", () => {
				const { wrapper, router, room } = setup({
					allowedOperations: { accessRoom: true, updateRoom: true, deleteRoom: true, editContent: true },
				});

				const menu = wrapper.getComponent({ name: "RoomMenu" });
				menu.vm.$emit("room:edit");

				expect(menu.emitted()).toHaveProperty("room:edit");

				expect(router.push).toHaveBeenCalledWith({
					name: "room-edit",
					params: { id: room.id },
				});
			});
		});

		describe("and user clicks on manage members", () => {
			it("should navigate to the member management page", () => {
				const { wrapper, router, room } = setup({
					allowedOperations: { accessRoom: true, updateRoom: true, deleteRoom: true, editContent: true },
				});

				const menu = wrapper.getComponent({ name: "RoomMenu" });
				menu.vm.$emit("room:manage-members");

				expect(menu.emitted()).toHaveProperty("room:manage-members");

				expect(router.push).toHaveBeenCalledWith({
					name: "room-members",
					params: { id: room.id },
				});
			});
		});

		describe("when a user clicks on leave room", () => {
			describe("and user has permission to leave room", () => {
				it("should call leaveRoom when dialog confirmed", async () => {
					vi.spyOn(confirmDialogUtils, "askConfirmation").mockResolvedValue(true);
					const { wrapper, roomStore } = setup({
						allowedOperations: { accessRoom: true, leaveRoom: true, viewContent: true },
					});

					const menu = wrapper.getComponent(RoomMenu);
					menu.vm.$emit("room:leave");
					await flushPromises();

					expect(roomStore.leaveRoom).toHaveBeenCalled();
				});

				it("should not call leaveRoom when dialog canceled", async () => {
					vi.spyOn(confirmDialogUtils, "askConfirmation").mockResolvedValue(false);
					const { wrapper, roomStore } = setup({ allowedOperations: { accessRoom: true, leaveRoom: true } });

					const menu = wrapper.getComponent(RoomMenu);
					await menu.vm.$emit("room:leave");
					await flushPromises();

					expect(roomStore.leaveRoom).not.toHaveBeenCalled();
				});
			});

			describe("when user has not the permission to leave the room", () => {
				it("should open leave room prohibited dialog", async () => {
					const { wrapper } = setup({ allowedOperations: { accessRoom: true, leaveRoom: false } });

					const menu = wrapper.getComponent(RoomMenu);
					await menu.vm.$emit("room:leave");
					const leaveRoomProhibitedDialog = wrapper.getComponent(LeaveRoomProhibitedDialog);

					expect(leaveRoomProhibitedDialog.isVisible()).toBe(true);
					expect(leaveRoomProhibitedDialog.props("modelValue")).toEqual(true);
				});
			});
		});

		describe("and user clicks on share room", () => {
			describe("when user has permission to share room", () => {
				it("should start the share flow", () => {
					const { wrapper, room } = setup({
						allowedOperations: { accessRoom: true, shareRoom: true },
					});

					const menu = wrapper.getComponent({ name: "RoomMenu" });
					menu.vm.$emit("room:share");

					expect(useShareFlowMock.executeShare).toHaveBeenCalledWith({
						id: room.id,
						type: ShareTokenParentType.ROOM,
					});
				});
			});

			describe("when user does not have permission to share room", () => {
				it("should not start the share flow", () => {
					const { wrapper } = setup({
						allowedOperations: { accessRoom: true, shareRoom: false },
					});

					const menu = wrapper.getComponent({ name: "RoomMenu" });
					menu.vm.$emit("room:share");

					expect(useShareFlowMock.executeShare).not.toHaveBeenCalled();
				});
			});
		});

		describe("when user clicks on copy room", () => {
			beforeEach(() => {
				useCopyFlowMock.executeCopyRoom.mockResolvedValue({
					success: true,
					result: { id: "copied-room-id", type: CopyElementType.ROOM, status: CopyStatusEnum.SUCCESS },
					error: undefined,
				});
			});

			describe("when user has permission to copy room", () => {
				it("should call executeCopyRoom", async () => {
					const { wrapper, room } = setup({
						allowedOperations: { accessRoom: true, copyRoom: true },
					});

					const menu = wrapper.getComponent({ name: "RoomMenu" });
					await menu.vm.$emit("room:copy");
					await flushPromises();

					expect(useCopyFlowMock.executeCopyRoom).toHaveBeenCalledWith(room.id);
				});
			});

			describe("when user does not have permission to copy room", () => {
				it("should not call executeCopyRoom", async () => {
					const { wrapper } = setup({
						allowedOperations: { accessRoom: true, copyRoom: false },
					});

					const menu = wrapper.getComponent(RoomMenu);
					await menu.vm.$emit("room:copy");

					expect(useCopyFlowMock.executeCopyRoom).not.toHaveBeenCalled();
				});
			});
		});
	});

	describe("when user wants to import a board", () => {
		const getFabItems = (wrapper: VueWrapper) => wrapper.getComponent(DefaultWireframe).props("fabItems") ?? [];

		it("should not offer the import when the feature is disabled", () => {
			const { wrapper } = setup({
				allowedOperations: { accessRoom: true, editContent: true },
				isBoardImportEnabled: false,
			});

			expect(getFabItems(wrapper)).toHaveLength(1);
			expect(wrapper.findComponent(BoardImportDialog).exists()).toBe(false);
		});

		it("should not offer the import when the user cannot edit the room content", () => {
			const { wrapper } = setup({
				allowedOperations: { accessRoom: true, editContent: false },
				isBoardImportEnabled: true,
			});

			expect(getFabItems(wrapper)).toHaveLength(0);
			expect(wrapper.findComponent(BoardImportDialog).exists()).toBe(false);
		});

		it("should open the import dialog for the room when the feature is enabled", async () => {
			const { wrapper, room } = setup({
				allowedOperations: { accessRoom: true, editContent: true },
				isBoardImportEnabled: true,
			});

			const importAction = getFabItems(wrapper).find((item) => item.dataTestId === "import-board-button");
			importAction?.clickHandler?.();
			await flushPromises();

			const dialog = wrapper.getComponent(BoardImportDialog);
			expect(dialog.props()).toMatchObject({
				modelValue: true,
				targetType: BoardImportTargetType.ROOM,
				targetId: room.id,
			});
		});

		it("should reload the boards when a board was imported", async () => {
			const { wrapper, roomDetailsStore, room } = setup({
				allowedOperations: { accessRoom: true, editContent: true },
				isBoardImportEnabled: true,
			});

			wrapper.getComponent(BoardImportDialog).vm.$emit("imported");
			await flushPromises();

			expect(roomDetailsStore.fetchRoomAndBoards).toHaveBeenCalledWith(room.id);
		});
	});

	describe("when user wants to create a board", () => {
		describe("and user does not have permission to edit room content", () => {
			it("should not render fa button", () => {
				const { wrapper } = setup({ allowedOperations: { accessRoom: true, editContent: false } });

				const fabButton = wrapper.findComponent("[data-testid='add-content-button']");
				expect(fabButton.exists()).toBe(false);
			});

			it("should navigate to copied room on successful copy", async () => {
				useCopyFlowMock.executeCopyRoom.mockResolvedValue({
					success: true,
					result: { id: "copied-room-id", type: CopyElementType.ROOM, status: CopyStatusEnum.SUCCESS },
					error: undefined,
				});

				const { wrapper, router } = setup({
					allowedOperations: { accessRoom: true, copyRoom: true },
				});

				const menu = wrapper.getComponent({ name: "RoomMenu" });
				await menu.vm.$emit("room:copy");

				expect(router.replace).toHaveBeenCalledWith({
					name: "room-details",
					params: { id: "copied-room-id" },
				});
			});
		});

		describe.each([false, true])("and the board import feature flag is %s", (isBoardImportEnabled) => {
			const openDialog = async (wrapper: VueWrapper) => {
				const fab = wrapper.getComponent(VFab).getComponent(VBtn);
				await fab.trigger("click");
				if (isBoardImportEnabled) {
					await wrapper.getComponent("[data-testid='create-board-button']").trigger("click");
				}
			};

			it("should render fab button when user has edit permissions", () => {
				const { wrapper } = setup({ allowedOperations: { accessRoom: true, editContent: true }, isBoardImportEnabled });

				const wireframe = wrapper.getComponent(DefaultWireframe);
				const fabItemIds = wireframe.props("fabItems")?.map((item) => item.dataTestId);

				const expectedIds = isBoardImportEnabled
					? ["add-content-button", "create-board-button", "import-board-button"]
					: ["add-content-button"];
				expect(fabItemIds).toEqual(expectedIds);
			});

			it("should open dialog when fab button is clicked", async () => {
				const { wrapper } = setup({ allowedOperations: { accessRoom: true, editContent: true }, isBoardImportEnabled });
				await openDialog(wrapper);

				const dialog = wrapper.findComponent(SelectBoardLayoutDialog).findComponent(VCard);
				expect(dialog.exists()).toBe(true);
			});

			describe("and user selects a multi-column layout", () => {
				it("should create a board with multi-column layout", async () => {
					const { wrapper, roomDetailsStore, room, router } = setup({
						allowedOperations: { accessRoom: true, editContent: true },
						isBoardImportEnabled,
					});
					const createdBoardId = "created-board-id";
					roomDetailsStore.createBoard.mockResolvedValue(createdBoardId);
					await openDialog(wrapper);

					const selectLayoutDialog = wrapper.getComponent(SelectBoardLayoutDialog);
					await selectLayoutDialog.vm.$emit("select", BoardLayout.COLUMNS);

					expect(roomDetailsStore.createBoard).toHaveBeenCalledWith(
						room.id,
						serverApi.BoardLayout.COLUMNS,
						"pages.roomDetails.board.defaultName"
					);
					expect(router.push).toHaveBeenCalledWith(`/boards/${createdBoardId}`);
				});
			});

			describe("and user selects a single-column layout", () => {
				it("should create a board with single-column layout", async () => {
					const { wrapper, roomDetailsStore, room, router } = setup({
						allowedOperations: { accessRoom: true, editContent: true },
						isBoardImportEnabled,
					});
					const createdBoardId = "created-list-board-id";
					roomDetailsStore.createBoard.mockResolvedValue(createdBoardId);
					await openDialog(wrapper);
					const selectLayoutDialog = wrapper.getComponent(SelectBoardLayoutDialog);
					await selectLayoutDialog.vm.$emit("select", BoardLayout.LIST);

					expect(roomDetailsStore.createBoard).toHaveBeenCalledWith(
						room.id,
						serverApi.BoardLayout.LIST,
						"pages.roomDetails.board.defaultName"
					);
					expect(router.push).toHaveBeenCalledWith(`/boards/${createdBoardId}`);
				});
			});
		});
	});

	describe("board actions", () => {
		describe("when user updates board visibility", () => {
			it("should call updateBoardVisibility when board has permission", () => {
				const boards = roomBoardGridItemFactory.buildList(1, {
					allowedOperations: { updateBoardVisibility: true },
				});
				const { wrapper, roomDetailsStore } = setup({ roomBoards: boards });

				const boardGrid = wrapper.getComponent(RoomBoardGrid);
				boardGrid.vm.$emit("update:boardVisibility", boards[0], true);

				expect(roomDetailsStore.updateBoardVisibility).toHaveBeenCalledWith(boards[0].id, true);
			});

			it("should not call updateBoardVisibility when board lacks permission", () => {
				const boards = roomBoardGridItemFactory.buildList(1, {
					allowedOperations: { updateBoardVisibility: false },
				});
				const { wrapper, roomDetailsStore } = setup({ roomBoards: boards });

				const boardGrid = wrapper.getComponent(RoomBoardGrid);
				boardGrid.vm.$emit("update:boardVisibility", boards[0], true);

				expect(roomDetailsStore.updateBoardVisibility).not.toHaveBeenCalled();
			});
		});

		describe("when user deletes a board", () => {
			it("should call deleteBoard when board has permission", () => {
				const boards = roomBoardGridItemFactory.buildList(1, {
					allowedOperations: { deleteBoard: true },
				});
				const { wrapper, roomDetailsStore } = setup({ roomBoards: boards });

				const boardGrid = wrapper.getComponent(RoomBoardGrid);
				boardGrid.vm.$emit("delete:board", boards[0]);

				expect(roomDetailsStore.deleteBoard).toHaveBeenCalledWith(boards[0].id, boards[0].title);
			});

			it("should not call deleteBoard when board lacks permission", () => {
				const boards = roomBoardGridItemFactory.buildList(1, {
					allowedOperations: { deleteBoard: false },
				});
				const { wrapper, roomDetailsStore } = setup({ roomBoards: boards });

				const boardGrid = wrapper.getComponent(RoomBoardGrid);
				boardGrid.vm.$emit("delete:board", boards[0]);

				expect(roomDetailsStore.deleteBoard).not.toHaveBeenCalled();
			});
		});

		describe("when user duplicates a board", () => {
			it("should call executeCopyBoard and refresh when board has permission", async () => {
				const boards = roomBoardGridItemFactory.buildList(1, {
					allowedOperations: { copyBoard: true },
				});
				useCopyFlowMock.executeCopyBoard.mockResolvedValue({
					success: true,
					result: { id: "copied-board-id", type: CopyElementType.BOARD, status: CopyStatusEnum.SUCCESS },
					error: undefined,
				});

				const { wrapper, roomDetailsStore, room } = setup({
					roomBoards: boards,
					allowedOperations: { accessRoom: true, viewContent: true },
				});

				const boardGrid = wrapper.getComponent(RoomBoardGrid);
				await boardGrid.vm.$emit("duplicate:board", boards[0]);
				await flushPromises();

				expect(useCopyFlowMock.executeCopyBoard).toHaveBeenCalledWith(boards[0].id);
				expect(roomDetailsStore.fetchRoomAndBoards).toHaveBeenCalledWith(room.id);
			});

			it("should not call executeCopyBoard when board lacks permission", async () => {
				const boards = roomBoardGridItemFactory.buildList(1, {
					allowedOperations: { copyBoard: false },
				});
				const { wrapper } = setup({ roomBoards: boards });

				const boardGrid = wrapper.getComponent(RoomBoardGrid);
				await boardGrid.vm.$emit("duplicate:board", boards[0]);
				await flushPromises();

				expect(useCopyFlowMock.executeCopyBoard).not.toHaveBeenCalled();
			});
		});
	});

	describe("room boards", () => {
		describe("when user can view room", () => {
			it("should render room boards", () => {
				const { wrapper } = setup({
					roomBoards: roomBoardGridItemFactory.buildList(3),
					allowedOperations: { accessRoom: true, viewContent: true },
				});

				const boardGrid = wrapper.findComponent(RoomBoardGrid);
				expect(boardGrid.props("boards").length).toEqual(3);
			});

			describe("when some boards are in draft mode", () => {
				const setupWithBoards = (options: {
					allowedOperations: Partial<serverApi.RoomItemResponseAllowedOperations> | undefined;
				}) => {
					const totalCount = 3;
					const inDraftMode = 1;
					const visibleCount = totalCount - inDraftMode;
					const visibleBoards = roomBoardGridItemFactory.buildList(visibleCount);
					const draftBoards = roomBoardGridItemFactory.buildList(inDraftMode, {
						isVisible: false,
					});
					const roomBoards = [...visibleBoards, ...draftBoards];
					const { wrapper } = setup({ roomBoards, allowedOperations: options.allowedOperations });
					return {
						wrapper,
						visibleCount,
						draftCount: draftBoards.length,
						totalCount,
					};
				};

				describe("when user can see drafts", () => {
					it("should render board tiles in draft mode", () => {
						const { wrapper, totalCount } = setupWithBoards({
							allowedOperations: { accessRoom: true, viewContent: true, viewDraftContent: true },
						});

						const boardGrid = wrapper.findComponent(RoomBoardGrid);

						expect(boardGrid.props("boards").length).toStrictEqual(totalCount);
					});
				});

				describe("when user cannot see draft content", () => {
					it("should not render board tiles in draft mode", () => {
						const { wrapper, visibleCount } = setupWithBoards({
							allowedOperations: { accessRoom: true, viewContent: true, viewDraftContent: false },
						});
						const boardGrid = wrapper.findComponent(RoomBoardGrid);

						expect(boardGrid.props("boards").length).toStrictEqual(visibleCount);
					});
				});
			});
		});

		describe("when user cannot view room", () => {
			it("should not render room boards", () => {
				const { wrapper } = setup({
					roomBoards: roomBoardGridItemFactory.buildList(3),
					allowedOperations: { accessRoom: false },
				});

				const boardGrid = wrapper.findComponent(RoomBoardGrid);

				expect(boardGrid.props("boards").length).toBe(0);
			});
		});
	});
});
