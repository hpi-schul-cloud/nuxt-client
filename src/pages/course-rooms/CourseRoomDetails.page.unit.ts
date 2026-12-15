import CourseRoomDetailsPage from "./CourseRoomDetails.page.vue";
import CourseRoomLockedPage from "./CourseRoomLocked.page.vue";
import CourseCommonCartridgeExportModal from "@/components/course-rooms/CourseCommonCartridgeExportModal.vue";
import CourseRoomGroups from "@/components/course-rooms/groups/CourseRoomGroups.vue";
import { ContentItemTypeEnum } from "@/types/enum/content-item-type.enum";
import {
	boardImportJobResponseFactory,
	createTestAppStore,
	createTestEnvStore,
	mockComposable,
	mockedPiniaStoreTyping,
	singleColumnBoardResponseFactory,
} from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { BoardImportJobStatus, BoardImportTargetType } from "@api-board-import";
import {
	BoardElementResponse,
	BoardElementResponseType as BoardTypes,
	BoardLayout,
	CopyElementType,
	CopyStatusEnum,
	ImportUserResponseRoleNames,
	Permission,
	ShareTokenBodyParamsParentType,
} from "@api-server";
import { useBoardImportJobsStore } from "@data-board-import";
import { useCourseRoomDetailsStore } from "@data-course-rooms";
import { BoardImportDialog } from "@feature-board-import";
import { useCopyFlow } from "@feature-copy";
import { useShareFlow } from "@feature-share";
import { createTestingPinia } from "@pinia/testing";
import { DefaultWireframe } from "@ui-layout";
import { RoomDotMenu, SelectBoardLayoutDialog } from "@ui-room-details";
import { FabAction, SpeedDialMenu } from "@ui-speed-dial-menu";
import { flushPromises, shallowMount, VueWrapper } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";
import { mock } from "vitest-mock-extended";
import { nextTick, reactive, ref } from "vue";
import { createRouterMock, injectRouterMock, RouterMock } from "vue-router-mock";
import { VBtn, VListItem } from "vuetify/components";
import { TabItem } from "vuetify/lib/components/VTabs/VTabs.mjs";

vi.mock("@data-common-cartridge");
vi.mock("@feature-copy/copy-flow.composable");
vi.mock("@feature-share/share-flow.composable");

const mockRuntimeConfig = ref<Record<string, unknown>>({});
vi.mock("@data-runtime-config", () => ({
	useRuntimeConfigStore: () => reactive({ runtimeConfig: mockRuntimeConfig }),
}));

const boardElements: Array<BoardElementResponse> = [
	{
		type: BoardTypes.TASK,
		content: {
			courseName: "Mathe",
			id: "59cce1d381297026d02cdc4b",
			name: "Private Aufgabe von Marla - mit Kurs, offen",
			createdAt: "2017-09-28T11:49:39.924Z",
			updatedAt: "2017-09-28T11:49:39.924Z",
			status: {
				submitted: 0,
				maxSubmissions: 2,
				graded: 0,
				isDraft: false,
				isSubstitutionTeacher: false,
				isFinished: false,
			},
			availableDate: "2017-09-20T11:00:00.000Z",
			dueDate: "2300-09-28T13:00:00.000Z",
			displayColor: "#54616e",
			description: "",
		},
	},
];

vi.mock("@data-common-cartridge");
const mockPermissionsCourseTeacher = [Permission.COURSE_CREATE, Permission.COURSE_EDIT];
const mockPermissionsCourseSubstitutionTeacher = [Permission.HOMEWORK_CREATE, Permission.HOMEWORK_EDIT];
const mockPermissionsStudent = [Permission.BASE_VIEW];

describe("CourseRoomDetails.page.vue", () => {
	let router: RouterMock;
	let useCopyFlowMock: Mocked<ReturnType<typeof useCopyFlow>>;
	let useShareFlowMock: Mocked<ReturnType<typeof useShareFlow>>;

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		mockRuntimeConfig.value = {};
		router = createRouterMock();
		injectRouterMock(router);

		useCopyFlowMock = mockComposable(useCopyFlow, {});
		vi.mocked(useCopyFlow).mockReturnValue(useCopyFlowMock);

		useShareFlowMock = mockComposable(useShareFlow, {});
		vi.mocked(useShareFlow).mockReturnValue(useShareFlowMock);
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	const setup = (
		options?: Partial<{
			permissionData: Permission[];
			roleName: ImportUserResponseRoleNames;
			isLocked: boolean;
			isSynchronized: boolean;
			isArchived: boolean;
			tab: string;
		}>
	) => {
		const { permissionData, roleName, isLocked, isSynchronized, isArchived, tab } = {
			permissionData: mockPermissionsCourseTeacher,
			roleName: ImportUserResponseRoleNames.TEACHER,
			isLocked: false,
			isSynchronized: false,
			isArchived: false,
			...options,
		};

		const singleColumnBoard = singleColumnBoardResponseFactory.build({
			elements: boardElements,
			isSynchronized,
			isArchived,
		});

		const courseRoomDetailsStore = mockedPiniaStoreTyping(useCourseRoomDetailsStore);

		Object.assign(courseRoomDetailsStore, {
			roomData: singleColumnBoard,
			scopePermissions: permissionData,
			isLocked,
			roomIsEmpty: false,
		});

		courseRoomDetailsStore.fetchContent.mockResolvedValue(undefined);
		courseRoomDetailsStore.fetchScopePermission.mockResolvedValue(undefined);
		courseRoomDetailsStore.createBoard.mockResolvedValue({
			id: "new-board-id",
		});

		createTestAppStore({
			me: {
				roles: [{ id: "0", name: roleName }],
				permissions: permissionData,
			},
		});

		vi.spyOn(window, "matchMedia").mockReturnValue(mock<MediaQueryList>());

		router.setParams({ id: singleColumnBoard.roomId });
		if (tab) {
			router.setQuery({ tab });
		}

		const wrapper = shallowMount(CourseRoomDetailsPage, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
				stubs: {
					DefaultWireframe: false,
					RoomDotMenu: false,
					SelectBoardLayoutDialog: false,
					CourseCommonCartridgeExportModal: false,
					VTabs: false,
					VTab: false,
					VChip: false,
					VBtn: false,
					VFab: false,
					VListItem: false,
					SpeedDialMenu: false,
					SpeedDialMenuAction: false,
					EndCourseSyncDialog: true,
					StartExistingCourseSyncDialog: true,
					UseFocusTrap: true,
					CopyInfoDialog: true,
				},
			},
		});

		return {
			wrapper,
			singleColumnBoard,
			router,
			courseRoomDetailsStore,
		};
	};

	it("should fetch data on mount", async () => {
		const { courseRoomDetailsStore } = setup();
		await flushPromises();

		expect(courseRoomDetailsStore.fetchContent).toHaveBeenCalled();
	});

	it("'to course files' button should have correct path", async () => {
		const { wrapper, singleColumnBoard } = setup();
		await flushPromises();

		const backButton = wrapper.find(".back-button");
		expect(backButton.attributes("href")).toBe("/files/courses/" + singleColumnBoard.roomId);
	});

	it("title should be the course name", async () => {
		const { wrapper, singleColumnBoard } = setup();
		await flushPromises();

		const title = wrapper.find('[data-testid="courses-course-title"]');
		expect(title.text()).toContain(singleColumnBoard.title);
	});

	describe("when course is locked", () => {
		it("should show the locked course page", async () => {
			const { wrapper } = setup({ isLocked: true });
			await flushPromises();

			const lockedCoursePage = wrapper.findComponent(CourseRoomLockedPage);
			expect(lockedCoursePage.exists()).toBe(true);
		});
	});

	describe("menu", () => {
		describe("'add task' button", () => {
			describe("when user does not have permission to create tasks", () => {
				it("should not render task creation button in FAB", async () => {
					const { wrapper } = setup({
						permissionData: [],
					});
					await flushPromises();
					const addTaskActionButton = wrapper.find('[data-testid="fab_button_add_task"]');

					expect(addTaskActionButton.exists()).toBe(false);
				});
			});

			describe("when user does have permission to create tasks", () => {
				it("should render task creation button in FAB", async () => {
					const { wrapper } = setup({
						permissionData: [Permission.HOMEWORK_CREATE],
					});
					await flushPromises();
					const addTaskActionButton = wrapper.find('[data-testid="fab_button_add_task"]');

					expect(addTaskActionButton.exists()).toBe(true);
				});
			});
		});

		describe("'import board' button", () => {
			const getImportAction = (wrapper: VueWrapper) => {
				const fabItems = wrapper.findComponent(DefaultWireframe).props("fabItems") as FabAction[] | undefined;
				const importAction = fabItems?.find((item) => item.dataTestId === "fab_button_import_board");

				return importAction;
			};

			describe("when 'FEATURE_BOARD_IMPORT_ENABLED' is turned off", () => {
				it("should not offer the import", async () => {
					createTestEnvStore({ FEATURE_BOARD_IMPORT_ENABLED: false });
					const { wrapper } = setup({ permissionData: [Permission.COURSE_EDIT] });
					await flushPromises();

					expect(getImportAction(wrapper)).toBeUndefined();
					expect(wrapper.findComponent(BoardImportDialog).exists()).toBe(false);
				});
			});

			describe("when 'FEATURE_BOARD_IMPORT_ENABLED' is turned on", () => {
				it("should not offer the import when user does not have course edit permission", async () => {
					createTestEnvStore({ FEATURE_BOARD_IMPORT_ENABLED: true });
					const { wrapper } = setup({ permissionData: [Permission.HOMEWORK_CREATE] });
					await flushPromises();

					expect(getImportAction(wrapper)).toBeUndefined();
					expect(wrapper.findComponent(BoardImportDialog).exists()).toBe(false);
				});

				it("should not offer the import when all sources are switched off", async () => {
					createTestEnvStore({ FEATURE_BOARD_IMPORT_ENABLED: true });
					mockRuntimeConfig.value = {
						BOARD_IMPORT_EDUMAPS_ENABLED: false,
						BOARD_IMPORT_TASKCARDS_ENABLED: false,
						BOARD_IMPORT_PADLET_ENABLED: false,
					};
					const { wrapper } = setup({ permissionData: [Permission.COURSE_EDIT] });
					await flushPromises();

					expect(getImportAction(wrapper)).toBeUndefined();
					expect(wrapper.findComponent(BoardImportDialog).exists()).toBe(false);
				});

				it("should open the import dialog for the course", async () => {
					createTestEnvStore({ FEATURE_BOARD_IMPORT_ENABLED: true });
					const { wrapper } = setup({ permissionData: [Permission.COURSE_EDIT] });
					await flushPromises();

					getImportAction(wrapper)?.clickHandler?.();
					await nextTick();

					const dialog = wrapper.findComponent(BoardImportDialog);
					expect(dialog.props()).toMatchObject({
						modelValue: true,
						targetType: BoardImportTargetType.COURSE,
						targetId: useCourseRoomDetailsStore().roomData.roomId,
					});
				});

				it("should watch the import jobs of the course", async () => {
					createTestEnvStore({ FEATURE_BOARD_IMPORT_ENABLED: true });
					setup({ permissionData: [Permission.COURSE_EDIT] });
					await flushPromises();

					expect(mockedPiniaStoreTyping(useBoardImportJobsStore).watchTarget).toHaveBeenCalledWith(
						BoardImportTargetType.COURSE,
						useCourseRoomDetailsStore().roomData.roomId
					);
				});

				it("should reload the course content when an import ends", async () => {
					createTestEnvStore({ FEATURE_BOARD_IMPORT_ENABLED: true });
					const { courseRoomDetailsStore } = setup({ permissionData: [Permission.COURSE_EDIT] });
					await flushPromises();

					mockedPiniaStoreTyping(useBoardImportJobsStore).onJobEnded.mock.calls[0][0](
						boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED })
					);
					await flushPromises();

					// fetchContent is called once during initialization and once after the import
					expect(courseRoomDetailsStore.fetchContent).toHaveBeenCalledTimes(2);
				});
			});
		});

		describe("'add board' button", () => {
			describe("when user does not have course edit permission", () => {
				it("should not render board creation button in FAB", async () => {
					const { wrapper } = setup({
						permissionData: [Permission.HOMEWORK_CREATE, Permission.TOPIC_CREATE],
					});
					await flushPromises();

					const addBoardActionButton = wrapper.find('[data-testid="fab_button_add_board"]');

					expect(addBoardActionButton.exists()).toBe(false);
				});
			});

			describe("when user has course edit permission", () => {
				it("should render the button to add board", async () => {
					const { wrapper } = setup({
						permissionData: [Permission.COURSE_EDIT],
					});
					await flushPromises();

					const addBoardActionButton = wrapper.find('[data-testid="fab_button_add_board"]');

					expect(addBoardActionButton.exists()).toBe(true);
				});

				describe("when 'add board' button is clicked", () => {
					it("should open layout dialog", async () => {
						const { wrapper } = setup({
							permissionData: [Permission.COURSE_EDIT],
						});
						await flushPromises();

						const layoutDialog = wrapper.findComponent(SelectBoardLayoutDialog);
						expect(layoutDialog.props("modelValue")).toBe(false);

						const speedDialMenu = wrapper.findComponent(SpeedDialMenu).findComponent(VBtn);
						await speedDialMenu.trigger("click");

						const addBoardActionButton = speedDialMenu.find('[data-testid="fab_button_add_board"]');
						await addBoardActionButton.trigger("click");

						expect(layoutDialog.props("modelValue")).toBe(true);
					});
				});
			});
		});
	});

	describe("headline menus", () => {
		describe("students", () => {
			it("should not have the menu button for students", async () => {
				const { wrapper } = setup({
					permissionData: mockPermissionsStudent,
				});
				await flushPromises();

				const menuButton = wrapper.findComponent(RoomDotMenu);
				expect(menuButton.props("menuItems")).toHaveLength(0);
			});
		});

		describe("teachers", () => {
			it("should have the menu button for course teachers", async () => {
				const { wrapper } = setup();
				await flushPromises();

				const menuButton = wrapper.findComponent(RoomDotMenu);
				expect(menuButton.exists()).toBe(true);
				expect(menuButton.props("menuItems").length).toBeGreaterThan(0);
			});

			it("should not have the menu button for substitution course teachers", async () => {
				const { wrapper } = setup({
					permissionData: mockPermissionsCourseSubstitutionTeacher,
				});
				await flushPromises();

				const menuButton = wrapper.findComponent(RoomDotMenu);
				expect(menuButton.props("menuItems")).toHaveLength(0);
			});

			describe("when 'FEATURE_COURSE_SHARE' & 'FEATURE_COPY_SERVICE_ENABLED' are turned off", () => {
				it("should only display 'edit/remove' action", async () => {
					const { wrapper } = setup();
					await flushPromises();

					const menuButton = wrapper.findComponent(RoomDotMenu);
					const menuItems = menuButton.props("menuItems") as Array<{
						dataTestId: string;
					}>;
					const dataTestIds = menuItems.map((item) => item.dataTestId);

					expect(dataTestIds).toContain("room-menu-edit-delete");
					expect(dataTestIds).not.toContain("room-menu-copy");
					expect(dataTestIds).not.toContain("room-menu-share");
				});
			});

			describe("when 'FEATURE_COPY_SERVICE_ENABLED' is turned on", () => {
				it("should display 'copy' action", async () => {
					createTestEnvStore({ FEATURE_COPY_SERVICE_ENABLED: true });
					const { wrapper } = setup();
					await flushPromises();

					const menuButton = wrapper.findComponent(RoomDotMenu);
					const menuItems = menuButton.props("menuItems") as Array<{
						dataTestId: string;
					}>;
					const dataTestIds = menuItems.map((item) => item.dataTestId);

					expect(dataTestIds).toContain("room-menu-edit-delete");
					expect(dataTestIds).toContain("room-menu-copy");
				});
			});

			describe("when 'FEATURE_COURSE_SHARE' is turned on", () => {
				it("should display 'share' action", async () => {
					createTestEnvStore({
						FEATURE_COURSE_SHARE: true,
						FEATURE_COPY_SERVICE_ENABLED: false,
					});
					const { wrapper } = setup();
					await flushPromises();

					const menuButton = wrapper.findComponent(RoomDotMenu);
					const menuItems = menuButton.props("menuItems") as Array<{
						dataTestId: string;
					}>;
					const dataTestIds = menuItems.map((item) => item.dataTestId);

					expect(dataTestIds).toContain("room-menu-edit-delete");
					expect(dataTestIds).toContain("room-menu-share");
					expect(dataTestIds).not.toContain("room-menu-copy");
				});
			});

			describe("when 'Edit/Delete' menu is clicked", () => {
				it("should redirect the page", async () => {
					const { wrapper, singleColumnBoard } = setup();
					await flushPromises();

					const menuButton = wrapper.findComponent(RoomDotMenu);
					const menuItems = menuButton.props("menuItems") as Array<{
						dataTestId: string;
						action: () => void;
					}>;
					const editAction = menuItems.find((item) => item.dataTestId === "room-menu-edit-delete");
					editAction?.action();

					expect(router.push).toHaveBeenCalledWith(`/courses/${singleColumnBoard.roomId}/edit`);
				});
			});

			describe("testing FEATURE_COPY_SERVICE_ENABLED feature flag", () => {
				describe("when 'Copy course' menu is clicked", () => {
					it("should copy course and redirect when 'Copy course' menu is clicked", async () => {
						createTestEnvStore({ FEATURE_COPY_SERVICE_ENABLED: true });
						const { wrapper } = setup();
						await flushPromises();

						useCopyFlowMock.executeCopyCourse.mockResolvedValue({
							success: true,
							result: { id: "copied-id", type: CopyElementType.COURSE, status: CopyStatusEnum.SUCCESS },
							error: undefined,
						});

						const menuButton = wrapper.findComponent(RoomDotMenu);
						const menuItems = menuButton.props("menuItems") as Array<{
							dataTestId: string;
							action: () => void;
						}>;
						const copyAction = menuItems.find((item) => item.dataTestId === "room-menu-copy");
						copyAction?.action();
						await flushPromises();

						expect(router.replace).toHaveBeenCalledWith("/rooms/copied-id");
					});
				});
			});

			describe("Course export", () => {
				describe("when 'FEATURE_COMMON_CARTRIDGE_COURSE_EXPORT_ENABLED' is turned off", () => {
					it("should not find export button when feature flag is false", async () => {
						createTestEnvStore({
							FEATURE_COMMON_CARTRIDGE_COURSE_EXPORT_ENABLED: false,
						});
						const { wrapper } = setup();
						await flushPromises();

						const menuButton = wrapper.findComponent(RoomDotMenu);
						const menuItems = menuButton.props("menuItems") as Array<{
							dataTestId: string;
						}>;
						const dataTestIds = menuItems.map((item) => item.dataTestId);

						expect(dataTestIds).not.toContain("room-menu-common-cartridge-download");
					});
				});

				describe("when 'FEATURE_COMMON_CARTRIDGE_COURSE_EXPORT_ENABLED' is turned on", () => {
					it("should open export modal when 'Export Course' menu is clicked", async () => {
						createTestEnvStore({
							FEATURE_COMMON_CARTRIDGE_COURSE_EXPORT_ENABLED: true,
						});
						const { wrapper } = setup();
						await flushPromises();

						const exportModal = wrapper.findComponent(CourseCommonCartridgeExportModal);
						expect(exportModal.props("isOpen")).toBe(false);

						const menuButton = wrapper.findComponent(RoomDotMenu);
						const menuItems = menuButton.props("menuItems") as Array<{
							dataTestId: string;
							action: () => void;
						}>;
						const exportAction = menuItems.find((item) => item.dataTestId === "room-menu-common-cartridge-download");
						exportAction?.action();
						await nextTick();

						expect(exportModal.props("isOpen")).toBe(true);
					});
				});
			});

			it("should call useShareFlow.executeShare when 'Share Course' menu is clicked", async () => {
				createTestEnvStore({ FEATURE_COURSE_SHARE: true });
				const { wrapper, singleColumnBoard } = setup();
				await flushPromises();

				const menuButton = wrapper.findComponent(RoomDotMenu);
				const menuItems = menuButton.props("menuItems") as Array<{
					dataTestId: string;
					action: () => void;
				}>;
				const shareAction = menuItems.find((item) => item.dataTestId === "room-menu-share");
				shareAction?.action();

				expect(useShareFlowMock.executeShare).toHaveBeenCalledWith({
					id: singleColumnBoard.roomId,
					type: ShareTokenBodyParamsParentType.COURSES,
				});
			});
		});
	});

	describe("groups tab", () => {
		const setupGroupsTab = (options: Parameters<typeof setup>[0]) => setup({ ...options, tab: "groups" });

		const groupFabItems = (wrapper: ReturnType<typeof setup>["wrapper"]) =>
			(wrapper.findComponent(DefaultWireframe).props("fabItems") as FabAction[] | undefined) ?? [];

		it("should show the course groups in nuxt-client", async () => {
			const { wrapper, singleColumnBoard } = setupGroupsTab({ permissionData: [] });
			await flushPromises();

			const groups = wrapper.findComponent(CourseRoomGroups);
			expect(groups.exists()).toBe(true);
			expect(groups.props("roomId")).toBe(singleColumnBoard.roomId);
		});

		it("should not show a FAB on the groups tab (the tab has its own create button)", async () => {
			const { wrapper } = setupGroupsTab({ permissionData: [Permission.COURSEGROUP_CREATE] });
			await flushPromises();

			expect(groupFabItems(wrapper)).toEqual([]);
		});
	});

	describe("board creation functionality", () => {
		describe("when add board action is triggered", () => {
			it("should open board layout dialog when add board action is triggered", async () => {
				const { wrapper } = setup({
					permissionData: [Permission.COURSE_EDIT],
				});
				await flushPromises();

				const layoutDialog = wrapper.findComponent(SelectBoardLayoutDialog);
				expect(layoutDialog.props("modelValue")).toBe(false);

				const wireframe = wrapper.findComponent(DefaultWireframe);
				const fabItems = wireframe.props("fabItems") as Array<{
					dataTestId: string;
					clickHandler?: () => void;
				}>;
				const addBoardAction = fabItems?.find((item) => item.dataTestId === "fab_button_add_board");
				addBoardAction?.clickHandler?.();
				await nextTick();

				expect(layoutDialog.props("modelValue")).toBe(true);
			});
		});

		describe("when a layout is selected", () => {
			it("should create board when layout is selected", async () => {
				const { wrapper, courseRoomDetailsStore, singleColumnBoard, router } = setup({
					permissionData: [Permission.COURSE_EDIT],
				});
				await flushPromises();

				const layoutDialog = wrapper.findComponent(SelectBoardLayoutDialog);
				await layoutDialog.vm.$emit("select", BoardLayout.COLUMNS);
				await flushPromises();

				expect(courseRoomDetailsStore.createBoard).toHaveBeenCalledWith({
					title: expect.any(String),
					parentType: "course",
					parentId: singleColumnBoard.roomId,
					layout: BoardLayout.COLUMNS,
				});

				expect(router.push).toHaveBeenCalledWith("/boards/new-board-id");
			});
		});
	});

	describe("copy functionality", () => {
		it("should redirect to copied room on successful course copy", async () => {
			createTestEnvStore({ FEATURE_COPY_SERVICE_ENABLED: true });
			const { wrapper, router } = setup();
			await flushPromises();

			useCopyFlowMock.executeCopyCourse.mockResolvedValue({
				result: { id: "copied-id", type: CopyElementType.COURSE, status: CopyStatusEnum.SUCCESS },
				success: true,
				error: undefined,
			});

			const menuButton = wrapper.findComponent(RoomDotMenu);
			const menuItems = menuButton.props("menuItems") as Array<{
				dataTestId: string;
				action: () => void;
			}>;
			const copyAction = menuItems.find((item) => item.dataTestId === "room-menu-copy");
			copyAction?.action();
			await flushPromises();

			expect(router.replace).toHaveBeenCalledWith("/rooms/copied-id");
		});
	});

	describe("sync functionality", () => {
		describe("when 'FEATURE_SCHULCONNEX_COURSE_SYNC_ENABLED' is enabled", () => {
			describe("and course is synchronized", () => {
				it("should show end sync option", async () => {
					createTestEnvStore({
						FEATURE_SCHULCONNEX_COURSE_SYNC_ENABLED: true,
					});
					const { wrapper } = setup({ isSynchronized: true });
					await flushPromises();

					const menuButton = wrapper.findComponent(RoomDotMenu);
					const menuItems = menuButton.props("menuItems") as Array<{
						dataTestId: string;
					}>;
					const dataTestIds = menuItems.map((item) => item.dataTestId);

					expect(dataTestIds).toContain("title-menu-end-sync");
				});

				describe("when end sync menu item is clicked", () => {
					it("should open end sync dialog", async () => {
						createTestEnvStore({
							FEATURE_SCHULCONNEX_COURSE_SYNC_ENABLED: true,
						});
						const { wrapper } = setup({ isSynchronized: true });
						await flushPromises();

						const endSyncDialog = wrapper.findComponent({ name: "EndCourseSyncDialog" });
						expect(endSyncDialog.props("isOpen")).toBe(false);

						const endSyncAction = wrapper
							.findComponent(RoomDotMenu)
							.find('[data-testid="title-menu-end-sync"]')
							.findComponent(VListItem);
						await endSyncAction.trigger("click");

						expect(endSyncDialog.props("isOpen")).toBe(true);
					});
				});

				describe("when end sync dialog emits success", () => {
					it("should refresh rooms", async () => {
						createTestEnvStore({
							FEATURE_SCHULCONNEX_COURSE_SYNC_ENABLED: true,
						});
						const { wrapper, courseRoomDetailsStore } = setup({ isSynchronized: true });
						await flushPromises();

						const endSyncDialog = wrapper.findComponent({ name: "EndCourseSyncDialog" });
						endSyncDialog.vm.$emit("success");
						await flushPromises();

						// fetchContent is called once during initialization and once on success
						expect(courseRoomDetailsStore.fetchContent).toHaveBeenCalledTimes(2);
					});
				});
			});

			describe("and course is not synchronized", () => {
				it("should show start sync option", async () => {
					createTestEnvStore({
						FEATURE_SCHULCONNEX_COURSE_SYNC_ENABLED: true,
					});
					const { wrapper } = setup({ isSynchronized: false });
					await flushPromises();

					const menuButton = wrapper.findComponent(RoomDotMenu);
					const menuItems = menuButton.props("menuItems") as Array<{
						dataTestId: string;
					}>;
					const dataTestIds = menuItems.map((item) => item.dataTestId);

					expect(dataTestIds).toContain("title-menu-start-sync");
				});

				describe("when start sync menu item is clicked", () => {
					it("should open start sync dialog", async () => {
						createTestEnvStore({
							FEATURE_SCHULCONNEX_COURSE_SYNC_ENABLED: true,
						});
						const { wrapper } = setup({ isSynchronized: false });
						await flushPromises();

						const menuButton = wrapper.findComponent(RoomDotMenu);
						const menuItems = menuButton.props("menuItems") as Array<{
							dataTestId: string;
							action: () => void;
						}>;
						const startSyncAction = menuItems.find((item) => item.dataTestId === "title-menu-start-sync");
						startSyncAction?.action();
						await nextTick();

						const startSyncDialog = wrapper.findComponent({ name: "StartExistingCourseSyncDialog" });
						expect(startSyncDialog.props("isOpen")).toBe(true);
					});
				});

				describe("when start sync dialog emits success", () => {
					it("should refresh room", async () => {
						createTestEnvStore({
							FEATURE_SCHULCONNEX_COURSE_SYNC_ENABLED: true,
						});
						const { wrapper, courseRoomDetailsStore } = setup({ isSynchronized: false });
						await flushPromises();

						const startSyncDialog = wrapper.findComponent({ name: "StartExistingCourseSyncDialog" });
						startSyncDialog.vm.$emit("success");
						await flushPromises();

						// fetchContent is called once during initialization and once on success
						expect(courseRoomDetailsStore.fetchContent).toHaveBeenCalledTimes(2);
					});
				});
			});
		});

		describe("user role behavior", () => {
			describe("when user is teacher with permission", () => {
				it("should show FAB items", async () => {
					const { wrapper } = setup({
						roleName: ImportUserResponseRoleNames.TEACHER,
						permissionData: [Permission.HOMEWORK_CREATE, Permission.TOPIC_CREATE, Permission.COURSE_EDIT],
					});
					await flushPromises();

					const wireframe = wrapper.findComponent(DefaultWireframe);
					const fabItems = wireframe.props("fabItems") as Array<{
						dataTestId: string;
					}>;

					expect(fabItems).toBeDefined();
					expect(fabItems.length).toBeGreaterThan(1);
				});
			});

			describe("when user is student", () => {
				it("should not show FAB items", async () => {
					const { wrapper } = setup({
						roleName: ImportUserResponseRoleNames.STUDENT,
						permissionData: [],
					});
					await flushPromises();

					const wireframe = wrapper.findComponent(DefaultWireframe);
					expect(wireframe.props("fabItems")).toBeUndefined();
				});
			});
		});

		describe("breadcrumbs", () => {
			it("should display correct breadcrumbs", async () => {
				const { wrapper, singleColumnBoard } = setup();
				await flushPromises();

				const wireframe = wrapper.findComponent(DefaultWireframe);
				const breadcrumbs = wireframe.props("breadcrumbs") as Array<{
					title: string;
					to?: string;
					disabled: boolean;
				}>;

				expect(breadcrumbs).toHaveLength(2);
				expect(breadcrumbs[0].to).toBe("/rooms/courses-overview");
				expect(breadcrumbs[1].title).toBe(singleColumnBoard.title);
				expect(breadcrumbs[1].disabled).toBe(true);
			});
		});

		describe("synchronized course chip", () => {
			it("should show synchronized chip when course is synchronized", async () => {
				const { wrapper } = setup({ isSynchronized: true });
				await flushPromises();

				const syncChip = wrapper.find('[data-testid="synced-course-chip"]');
				expect(syncChip.exists()).toBe(true);
			});

			it("should not show synchronized chip when course is not synchronized", async () => {
				const { wrapper } = setup({ isSynchronized: false });
				await flushPromises();

				const syncChip = wrapper.find('[data-testid="synced-course-chip"]');
				expect(syncChip.exists()).toBe(false);
			});
		});

		describe("tools tab", () => {
			it("should include tools tab when tabItems are computed", async () => {
				const { wrapper } = setup({
					permissionData: [Permission.CONTEXT_TOOL_ADMIN, Permission.COURSE_EDIT],
				});
				await flushPromises();

				const toolsTab = wrapper.find('[data-testid="tools-tab"]');
				expect(toolsTab.exists()).toBe(true);
			});
		});

		describe("copy board element functionality", () => {
			it("should call copy and fetch content when copy-board-element event is emitted", async () => {
				const { wrapper } = setup();
				await flushPromises();

				// Find the component that emits copy-board-element (rendered as a stub)
				const roomContent = wrapper.findComponent('[data-testid="room-content"]') as VueWrapper<TabItem>;

				useCopyFlowMock.executeCopyLesson.mockResolvedValue({
					success: true,
					result: { id: "copied-lesson-id", type: CopyElementType.LESSON, status: CopyStatusEnum.SUCCESS },
					error: undefined,
				});

				roomContent.vm.$emit("copy-board-element", {
					id: "board-element-id",
					type: ContentItemTypeEnum.Lesson,
				});
				await flushPromises();

				expect(useCopyFlowMock.executeCopyLesson).toHaveBeenCalled();
			});
		});

		describe("page visibility handling", () => {
			it("should add pageshow event listener on mount", async () => {
				const addEventListenerSpy = vi.spyOn(window, "addEventListener");
				setup();
				await flushPromises();

				expect(addEventListenerSpy).toHaveBeenCalledWith("pageshow", expect.any(Function));
			});

			it("should remove pageshow event listener on unmount", async () => {
				const removeEventListenerSpy = vi.spyOn(window, "removeEventListener");
				const { wrapper } = setup();
				await flushPromises();

				wrapper.unmount();

				expect(removeEventListenerSpy).toHaveBeenCalledWith("pageshow", expect.any(Function));
			});

			describe("when page is restored from cache", () => {
				describe("and tab query is present", () => {
					it("should set active tab from query", async () => {
						const { router } = setup();
						await flushPromises();

						await router.push({ query: { tab: "tools" } });
						await flushPromises();

						// Simulate page being restored from bfcache
						const pageshowEvent = new PageTransitionEvent("pageshow", { persisted: true });
						window.dispatchEvent(pageshowEvent);
						await flushPromises();

						expect(router.currentRoute.value.query.tab).toBe("tools");
					});
				});

				describe("and tab query is not present", () => {
					it("should set active tab to learn-content", async () => {
						const { wrapper, router } = setup();
						await flushPromises();

						await router.push({ query: { tab: "tools" } });
						await flushPromises();

						// Clear query to simulate coming back with no tab
						await router.push({ query: {} });
						await flushPromises();

						// Simulate page being restored from bfcache
						const pageshowEvent = new PageTransitionEvent("pageshow", { persisted: true });
						window.dispatchEvent(pageshowEvent);
						await flushPromises();

						const tabs = wrapper.find(".v-tabs");
						expect(tabs.exists()).toBe(true);
					});
				});
			});
		});

		describe("export modal", () => {
			it("should close export modal when update:is-open event is emitted with false", async () => {
				createTestEnvStore({ FEATURE_COMMON_CARTRIDGE_COURSE_EXPORT_ENABLED: true });
				const { wrapper } = setup();
				await flushPromises();

				const menuButton = wrapper.findComponent(RoomDotMenu);
				const menuItems = menuButton.props("menuItems") as Array<{
					dataTestId: string;
					action: () => void;
				}>;
				const exportAction = menuItems.find((item) => item.dataTestId === "room-menu-common-cartridge-download");
				exportAction?.action();
				await nextTick();

				const exportModal = wrapper.findComponent(CourseCommonCartridgeExportModal);
				expect(exportModal.props("isOpen")).toBe(true);

				// happens when pressing ESC or clicking outside the modal
				exportModal.vm.$emit("update:isOpen", false);
				await nextTick();

				expect(exportModal.props("isOpen")).toBe(false);
			});
		});
	});
	describe("archived course", () => {
		it("should show archived chip when course is archived", async () => {
			const { wrapper } = setup({ isArchived: true });
			await flushPromises();

			expect(wrapper.text()).toContain("pages.courseRooms.headerSection.archived");
		});
	});

	describe("share-board-element event handling", () => {
		describe.each([
			{
				type: ShareTokenBodyParamsParentType.COLUMN_BOARD,
				featureName: "FEATURE_COLUMN_BOARD_SHARE",
				enabledEnv: { FEATURE_COLUMN_BOARD_SHARE: true },
				disabledEnv: { FEATURE_COLUMN_BOARD_SHARE: false },
			},
			{
				type: ShareTokenBodyParamsParentType.LESSONS,
				featureName: "FEATURE_LESSON_SHARE",
				enabledEnv: { FEATURE_LESSON_SHARE: true },
				disabledEnv: { FEATURE_LESSON_SHARE: false },
			},
			{
				type: ShareTokenBodyParamsParentType.TASKS,
				featureName: "FEATURE_TASK_SHARE",
				enabledEnv: { FEATURE_TASK_SHARE: true },
				disabledEnv: { FEATURE_TASK_SHARE: false },
			},
			{
				type: ShareTokenBodyParamsParentType.COURSES,
				featureName: "FEATURE_COURSE_SHARE",
				enabledEnv: { FEATURE_COURSE_SHARE: true },
				disabledEnv: { FEATURE_COURSE_SHARE: false },
			},
		])("for type $type", ({ type, featureName, enabledEnv, disabledEnv }) => {
			describe(`when ${featureName} is enabled`, () => {
				it("should call executeShare with the correct params", async () => {
					createTestEnvStore(enabledEnv);
					const { wrapper } = setup();
					await flushPromises();

					const roomContent = wrapper.findComponent('[data-testid="room-content"]') as VueWrapper;
					roomContent.vm.$emit("share-board-element", { id: "element-id", type });
					await nextTick();

					expect(useShareFlowMock.executeShare).toHaveBeenCalledWith({ id: "element-id", type });
				});
			});

			describe(`when ${featureName} is disabled`, () => {
				it("should not call executeShare", async () => {
					createTestEnvStore(disabledEnv);
					const { wrapper } = setup();
					await flushPromises();

					const roomContent = wrapper.findComponent('[data-testid="room-content"]') as VueWrapper;
					roomContent.vm.$emit("share-board-element", { id: "element-id", type });
					await nextTick();

					expect(useShareFlowMock.executeShare).not.toHaveBeenCalled();
				});
			});
		});
	});
});
