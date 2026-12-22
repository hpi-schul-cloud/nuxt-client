import FileAlerts from "./content/alert/FileAlerts.vue";
import { useFileAlerts } from "./content/alert/useFileAlerts.composable";
import FileContent from "./content/FileContent.vue";
import FileContentElement from "./FileContentElement.vue";
import { FileProperties } from "./shared/types/file-properties";
import { FileAlert } from "./shared/types/FileAlert.enum";
import FileUpload from "./upload/FileUpload.vue";
import { convertDownloadToPreviewUrl, downloadFile } from "@/utils/fileHelper";
import { createTestEnvStore, mockComposable } from "@@/tests/test-utils";
import { fileElementResponseFactory } from "@@/tests/test-utils/factory/fileElementResponseFactory";
import { fileRecordFactory } from "@@/tests/test-utils/factory/filerecordResponse.factory";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { FileRecordScanStatus, PreviewStatus, PreviewWidth } from "@api-file-storage";
import { FileElementResponse } from "@api-server";
import { useBoardAllowedOperations, useContentElementState } from "@data-board";
import * as FileStorageApi from "@data-file";
import { mdiFileDocumentOutline } from "@icons/material";
import { createTestingPinia } from "@pinia/testing";
import { EmptyElement } from "@ui-board";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { computed, nextTick, reactive, ref } from "vue";
import { createRouterMock, injectRouterMock } from "vue-router-mock";
import { VCard } from "vuetify/components";

const openLightBoxMock = vi.hoisted(() => vi.fn());

vi.mock("@data-board");
vi.mock("@feature-board");
vi.mock("./content/alert/useFileAlerts.composable");
vi.mock("@/utils/fileHelper", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/utils/fileHelper")>();

	return {
		...actual,
		downloadFile: vi.fn(actual.downloadFile),
	};
});
vi.mock("@ui-light-box", () => ({
	LightBoxContentType: {
		IMAGE: "IMAGE",
	},
	useLightBox: () => ({
		open: openLightBoxMock,
	}),
}));

describe("FileContentElement", () => {
	beforeEach(() => {
		const router = createRouterMock({
			routes: [{ path: "/collabora/:id", name: "collabora", component: { template: "<div />" } }],
		});
		injectRouterMock(router);
	});

	const getWrapper = (props: {
		element: FileElementResponse;
		isEditMode: boolean;
		columnIndex: number;
		rowIndex: number;
		elementIndex: number;
		isCollaboraEnabled?: boolean;
	}) => {
		const menu = "slot-menu";

		const alertsArray: FileAlert[] = [];
		const useFileAlertsMock = mockComposable(useFileAlerts, {
			addAlert: vi.fn((alert: FileAlert) => {
				alertsArray.push(alert);
			}),
			alerts: computed(() => alertsArray),
		});
		vi.mocked(useFileAlerts).mockReturnValue(useFileAlertsMock);

		setActivePinia(createTestingPinia());
		createTestEnvStore({
			FEATURE_COLUMN_BOARD_COLLABORA_ENABLED: props.isCollaboraEnabled ?? false,
		});

		const wrapper = shallowMount(FileContentElement, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
			},
			props,
			slots: {
				menu,
			},
		});

		return { wrapper, menu, addAlertMock: useFileAlertsMock.addAlert, mockedAlerts: alertsArray };
	};

	afterEach(() => {
		vi.resetAllMocks();
	});

	describe("when file fetching fails", () => {
		const setup = () => {
			const element = fileElementResponseFactory.build();

			const fileStorageApiMock = mockComposable(FileStorageApi.useFileStorageApi);
			vi.spyOn(FileStorageApi, "useFileStorageApi").mockReturnValueOnce(fileStorageApiMock);
			fileStorageApiMock.fetchFiles.mockRejectedValueOnce(new Error());
			fileStorageApiMock.getFileRecordsByParentId.mockReturnValueOnce([]);

			vi.mocked(useBoardAllowedOperations).mockReturnValue({
				allowedOperations: computed(() => ({ createFileElement: true }) as unknown),
			} as ReturnType<typeof useBoardAllowedOperations>);

			const useContentElementStateMock = vi.mocked(useContentElementState);
			const fileContentElement = fileElementResponseFactory.build();
			useContentElementStateMock.mockReturnValueOnce({
				modelValue: ref(fileContentElement),
				computedElement: computed(() => fileContentElement),
			});

			const { wrapper, addAlertMock, mockedAlerts } = getWrapper({
				element,
				isEditMode: false,
				columnIndex: 0,
				rowIndex: 1,
				elementIndex: 2,
			});

			return {
				wrapper,
				fileStorageApiMock,
				addAlertMock,
				mockedAlerts,
			};
		};
		it("should add FILE_STORAGE_ERROR alert when fetch fails", async () => {
			const { fileStorageApiMock, addAlertMock } = setup();
			await flushPromises();

			expect(fileStorageApiMock.fetchFiles).toHaveBeenCalledTimes(1);
			expect(addAlertMock).toHaveBeenCalledWith(FileAlert.FILE_STORAGE_ERROR);
		});

		it("should add alert", async () => {
			const { addAlertMock } = setup();
			await flushPromises();

			expect(addAlertMock).toHaveBeenCalledTimes(1);
		});
	});

	describe("when component is in view mode", () => {
		describe("when file record is not available", () => {
			const setup = () => {
				const element = fileElementResponseFactory.build();

				const fileStorageApiMock = mockComposable(FileStorageApi.useFileStorageApi);
				vi.spyOn(FileStorageApi, "useFileStorageApi").mockReturnValueOnce(fileStorageApiMock);

				fileStorageApiMock.getFileRecordsByParentId.mockReturnValueOnce([]);

				vi.mocked(useBoardAllowedOperations).mockReturnValue({
					allowedOperations: computed(() => ({ createFileElement: true }) as unknown),
				} as ReturnType<typeof useBoardAllowedOperations>);

				const useContentElementStateMock = vi.mocked(useContentElementState);
				const fileContentElement = fileElementResponseFactory.build();
				useContentElementStateMock.mockReturnValueOnce({
					modelValue: ref(fileContentElement),
					computedElement: computed(() => fileContentElement),
				});

				const { wrapper, menu } = getWrapper({
					element,
					isEditMode: false,
					columnIndex: 0,
					rowIndex: 1,
					elementIndex: 2,
				});

				return {
					wrapper,
					element,
					menu,
				};
			};

			it("should be found in dom", () => {
				const { wrapper } = setup();

				expect(wrapper.findComponent(FileContentElement).exists()).toBe(true);
			});

			it("should render EmptyElement", () => {
				const { wrapper } = setup();

				const card = wrapper.findComponent({ ref: "fileContentElement" });
				const emptyElement = wrapper.findComponent(EmptyElement);
				expect(card.exists()).toBe(false);
				expect(emptyElement.exists()).toBe(true);
				expect(emptyElement.props("icon")).toBe(mdiFileDocumentOutline);
				expect(emptyElement.props("title")).toBe("components.cardElement.fileElement.noElement");
			});

			it("should not render FileContent component", async () => {
				const { wrapper } = setup();

				await nextTick();
				const fileContent = wrapper.findComponent(FileContent);

				expect(fileContent.exists()).toBe(false);
			});

			it("should not render FileUpload component", async () => {
				const { wrapper } = setup();

				await nextTick();

				const fileUpload = wrapper.findComponent(FileUpload);
				expect(fileUpload.exists()).toBe(false);
			});

			it("should not render slot menu component", async () => {
				const { wrapper, menu } = setup();
				await nextTick();

				expect(wrapper.html()).not.toContain(menu);
			});

			it("should not render card or empty element when user has no edit permissions", () => {
				vi.mocked(useBoardAllowedOperations).mockReturnValue({
					allowedOperations: computed(() => ({ updateElement: false, createFileElement: false }) as unknown),
				} as ReturnType<typeof useBoardAllowedOperations>);

				const { wrapper } = setup();

				const card = wrapper.findComponent({ ref: "fileContentElement" });
				expect(card.exists()).toBe(false);
				expect(wrapper.text()).not.toContain("components.cardElement.fileElement.noElement");
			});
		});

		describe("when file record is available", () => {
			const setup = (props?: {
				scanStatus?: FileRecordScanStatus;
				previewStatus?: PreviewStatus;
				isUploading?: boolean;
				isCollaboraEnabled?: boolean;
				mimeType?: string;
				isCollaboraEditable?: boolean;
				alternativeText?: string;
			}) => {
				const element = fileElementResponseFactory.build();
				element.content.alternativeText = props?.alternativeText ?? "alternativeText";
				const fileRecordResponse = fileRecordFactory.build({
					securityCheckStatus: props?.scanStatus ?? FileRecordScanStatus.PENDING,
					previewStatus: props?.previewStatus ?? PreviewStatus.PREVIEW_POSSIBLE,
					isUploading: props?.isUploading,
					mimeType: props?.mimeType ?? "application/pdf",
					isCollaboraEditable: props?.isCollaboraEditable ?? false,
				});

				const fileStorageApiMock = mockComposable(FileStorageApi.useFileStorageApi);
				vi.spyOn(FileStorageApi, "useFileStorageApi").mockReturnValueOnce(fileStorageApiMock);
				fileStorageApiMock.getFileRecordsByParentId.mockReturnValueOnce([fileRecordResponse]);

				const expectedFileProperties: FileProperties = {
					name: fileRecordResponse.name,
					isDownloadAllowed: true,
					url: fileRecordResponse.url,
					previewUrl: convertDownloadToPreviewUrl(fileRecordResponse.url, PreviewWidth._500),
					size: fileRecordResponse.size,
					previewStatus: fileRecordResponse.previewStatus,
					element,
					mimeType: fileRecordResponse.mimeType,
					isCollaboraEditable: fileRecordResponse.isCollaboraEditable,
				};

				vi.mocked(useBoardAllowedOperations).mockReturnValue({
					allowedOperations: computed(() => ({ createFileElement: true }) as unknown),
				} as ReturnType<typeof useBoardAllowedOperations>);

				const useContentElementStateMock = vi.mocked(useContentElementState);
				const fileContentElement = fileElementResponseFactory.build();
				useContentElementStateMock.mockReturnValueOnce({
					modelValue: ref(fileContentElement),
					computedElement: computed(() => fileContentElement),
				});

				const { wrapper, menu, addAlertMock } = getWrapper({
					element,
					isEditMode: false,
					columnIndex: 0,
					rowIndex: 1,
					elementIndex: 2,
					isCollaboraEnabled: props?.isCollaboraEnabled,
				});

				return {
					wrapper,
					fileRecordResponse,
					element,
					expectedFileProperties,
					menu,
					addAlertMock,
					fileStorageApiMock,
				};
			};

			it("refetches file metadata after a polling snapshot replaces the element", async () => {
				const { wrapper, element, fileStorageApiMock } = setup();
				fileStorageApiMock.getFileRecordsByParentId.mockReturnValue([]);
				await flushPromises();
				fileStorageApiMock.fetchFiles.mockClear();
				await wrapper.setProps({
					element: { ...element, content: { ...element.content, caption: "Upload complete" } },
				});
				await flushPromises();
				expect(fileStorageApiMock.fetchFiles).toHaveBeenCalledTimes(1);
				expect(fileStorageApiMock.fetchFiles.mock.calls[0][0]).toBe(element.id);
			});

			it("refetches file metadata after a socket update mutates the element", async () => {
				const { wrapper, element, fileStorageApiMock } = setup();
				fileStorageApiMock.getFileRecordsByParentId.mockReturnValue([]);
				await flushPromises();
				const updatedElement = reactive({ ...element });
				await wrapper.setProps({ element: updatedElement });
				await flushPromises();
				fileStorageApiMock.fetchFiles.mockClear();
				updatedElement.content.caption = "Upload complete";
				await flushPromises();
				expect(fileStorageApiMock.fetchFiles).toHaveBeenCalledTimes(1);
			});

			describe("when file is uploaded", () => {
				it("should pass isOutlined prop to v-card", async () => {
					const { wrapper } = setup();

					await nextTick();

					const card = wrapper.findComponent({ ref: "fileContentElement" });

					expect(card.props("variant")).toBe("outlined");
				});
			});

			describe("when file is uploading", () => {
				it("should pass isOutlined prop to v-card", async () => {
					const { wrapper } = setup({ isUploading: true });

					await nextTick();

					const card = wrapper.findComponent({ ref: "fileContentElement" });

					expect(card.props("variant")).toBe("text");
				});
			});

			describe("when file content emits add:alert event", () => {
				it("should add event payload to emittedAlerts", async () => {
					const { wrapper, addAlertMock } = setup();

					await nextTick();

					const fileContent = wrapper.findComponent(FileContent);
					const alert = FileAlert.VIDEO_FORMAT_ERROR;
					fileContent.vm.$emit("add:alert", alert);

					expect(addAlertMock).toHaveBeenCalledWith(alert);
				});
			});

			describe("when file content emits fetch:file event", () => {
				it("should call fetchFile when FileContent emits fetch:file event", async () => {
					const { wrapper, fileStorageApiMock } = setup();

					await nextTick();

					expect(fileStorageApiMock.fetchFiles).toHaveBeenCalledTimes(1);

					const fileContent = wrapper.findComponent(FileContent);
					fileContent.vm.$emit("fetch:file");

					expect(fileStorageApiMock.fetchFiles).toHaveBeenCalledTimes(2);
				});
			});

			describe("when v-card emits keydown.down event", () => {
				it("should not emit move-keyboard:edit event", async () => {
					const { wrapper } = setup();

					const card = wrapper.findComponent({ ref: "fileContentElement" });
					card.vm.$emit(
						"keydown",
						new KeyboardEvent("keydown", {
							key: "ArrowDown",
							keyCode: 40,
						})
					);

					await nextTick();
					await nextTick();

					expect(wrapper.emitted("move-keyboard:edit")).toBeUndefined();
				});
			});

			describe("when v-card emits keydown.up event", () => {
				it("should not emit move-keyboard:edit event", async () => {
					const { wrapper } = setup();

					const card = wrapper.findComponent({ ref: "fileContentElement" });
					card.vm.$emit(
						"keydown",
						new KeyboardEvent("keydown", {
							key: "ArrowUp",
							keyCode: 38,
						})
					);

					await nextTick();
					await nextTick();

					expect(wrapper.emitted("move-keyboard:edit")).toBeUndefined();
				});
			});

			describe("when no virus is detected", () => {
				it("should be found in dom", () => {
					const { wrapper } = setup();

					const fileContentElement = wrapper.findComponent(FileContentElement);
					expect(fileContentElement.exists()).toBe(true);
				});

				it("should call fetchFile", async () => {
					const { fileStorageApiMock } = setup();

					await nextTick();
					await nextTick();

					expect(fileStorageApiMock.fetchFiles).toHaveBeenCalledTimes(1);
				});

				it("should render FileContent component", async () => {
					const { wrapper } = setup();
					await nextTick();

					const fileContent = wrapper.findComponent(FileContent);

					expect(fileContent.exists()).toBe(true);
				});

				it("should pass correct fileProperties to FileContent", async () => {
					const { wrapper, expectedFileProperties } = setup();
					await nextTick();

					const fileProperties = wrapper.findComponent(FileContent).props("fileProperties");

					expect(fileProperties).toEqual(expectedFileProperties);
				});

				it("should not render File Upload component", async () => {
					const { wrapper } = setup();
					await nextTick();

					const fileUpload = wrapper.findComponent(FileUpload);
					expect(fileUpload.exists()).toBe(false);
				});

				it("should not render slot menu component", async () => {
					const { wrapper, menu } = setup();
					await nextTick();

					expect(wrapper.html()).not.toContain(menu);
				});
			});

			describe("when a virus is detected", () => {
				it("should pass correct props to FileContent component", async () => {
					const { wrapper, expectedFileProperties } = setup({
						scanStatus: FileRecordScanStatus.BLOCKED,
						previewStatus: PreviewStatus.PREVIEW_NOT_POSSIBLE_SCAN_STATUS_BLOCKED,
					});
					await nextTick();

					const fileProperties = wrapper.findComponent(FileContent).props("fileProperties");

					expectedFileProperties.isDownloadAllowed = false;
					expectedFileProperties.previewUrl = undefined;
					expect(fileProperties).toEqual(expectedFileProperties);
				});
			});

			describe("when collabora feature is enabled and mime typ is collabora type", () => {
				it("should add aria label to v-card", () => {
					const { wrapper } = setup({
						isCollaboraEnabled: true,
						mimeType: "application/vnd.oasis.opendocument.text",
						isCollaboraEditable: true,
					});

					const card = wrapper.findComponent(VCard);

					expect(card.attributes("aria-label")).toBe("components.cardElement.fileElement.openOfficeDocument");
				});

				describe("when card is clicked", () => {
					it("should open collabora url in new tab", () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: true,
							mimeType: "application/vnd.oasis.opendocument.text",
							isCollaboraEditable: true,
						});
						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						card.trigger("click");

						expect(windowOpenSpy).toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}?edit=true`, "_blank");
						windowOpenSpy.mockRestore();
					});
				});

				describe("when card is focused and enter is pressed", () => {
					it("should open collabora url in new tab", async () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: true,
							mimeType: "application/vnd.oasis.opendocument.text",
							isCollaboraEditable: true,
						});

						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						await card.trigger("keydown.enter");

						expect(windowOpenSpy).toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}?edit=true`, "_blank");

						windowOpenSpy.mockRestore();
					});
				});
			});

			describe("when mime type is pdf", () => {
				it("should open pdf url in new tab when file content emits activate", async () => {
					const { wrapper, fileRecordResponse } = setup({
						isCollaboraEnabled: false,
						mimeType: "application/pdf",
						isCollaboraEditable: false,
					});

					const windowOpenMock = vi.fn();
					const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

					wrapper.findComponent(FileContent).vm.$emit("activate");

					expect(windowOpenSpy).toHaveBeenCalledWith(fileRecordResponse.url, "_blank");
					windowOpenSpy.mockRestore();
				});

				it("should open pdf url in new tab when card is clicked", async () => {
					const { wrapper, fileRecordResponse } = setup({
						isCollaboraEnabled: false,
						mimeType: "application/pdf",
						isCollaboraEditable: false,
					});
					const card = wrapper.findComponent(VCard);

					const windowOpenMock = vi.fn();
					const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

					await card.trigger("click");

					expect(windowOpenSpy).toHaveBeenCalledWith(fileRecordResponse.url, "_blank");
					windowOpenSpy.mockRestore();
				});

				it("should open pdf url in new tab when enter is pressed", async () => {
					const { wrapper, fileRecordResponse } = setup({
						isCollaboraEnabled: false,
						mimeType: "application/pdf",
						isCollaboraEditable: false,
					});

					const card = wrapper.findComponent(VCard);

					const windowOpenMock = vi.fn();
					const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

					await card.trigger("keydown.enter");

					expect(windowOpenSpy).toHaveBeenCalledWith(fileRecordResponse.url, "_blank");

					windowOpenSpy.mockRestore();
				});
			});

			describe("when mime type is image", () => {
				it("should open image in lightbox when card is clicked", async () => {
					const { wrapper, fileRecordResponse } = setup({
						isCollaboraEnabled: false,
						mimeType: "image/png",
						isCollaboraEditable: false,
					});

					const card = wrapper.findComponent(VCard);
					await card.trigger("click");

					expect(openLightBoxMock).toHaveBeenCalledWith(
						expect.objectContaining({
							type: "IMAGE",
							downloadUrl: fileRecordResponse.url,
							previewUrl: convertDownloadToPreviewUrl(fileRecordResponse.url),
							alt: "alternativeText",
							name: fileRecordResponse.name,
						})
					);
				});

				it("should use file name as alt text fallback when alternative text is empty", async () => {
					const { wrapper, fileRecordResponse } = setup({
						isCollaboraEnabled: false,
						mimeType: "image/png",
						isCollaboraEditable: false,
						alternativeText: "",
					});

					const card = wrapper.findComponent(VCard);
					await card.trigger("click");

					expect(openLightBoxMock).toHaveBeenCalledWith(
						expect.objectContaining({
							alt: expect.stringContaining(fileRecordResponse.name),
						})
					);
				});

				it("should open image in lightbox when enter is pressed", async () => {
					const { wrapper, fileRecordResponse } = setup({
						isCollaboraEnabled: false,
						mimeType: "image/png",
						isCollaboraEditable: false,
					});

					const card = wrapper.findComponent(VCard);
					await card.trigger("keydown.enter");

					expect(openLightBoxMock).toHaveBeenCalledWith(
						expect.objectContaining({
							type: "IMAGE",
							downloadUrl: fileRecordResponse.url,
							previewUrl: convertDownloadToPreviewUrl(fileRecordResponse.url),
							alt: "alternativeText",
							name: fileRecordResponse.name,
						})
					);
				});
			});

			describe("when mime type has no dedicated preview", () => {
				it("should download file when card is clicked", async () => {
					const { wrapper, fileRecordResponse } = setup({
						previewStatus: PreviewStatus.PREVIEW_NOT_POSSIBLE_WRONG_MIME_TYPE,
						isCollaboraEnabled: false,
						mimeType: "application/zip",
						isCollaboraEditable: false,
					});

					const card = wrapper.findComponent(VCard);
					await card.trigger("click");

					expect(vi.mocked(downloadFile)).toHaveBeenCalledWith(fileRecordResponse.url, fileRecordResponse.name);
				});

				it("should download file when enter is pressed", async () => {
					const { wrapper, fileRecordResponse } = setup({
						previewStatus: PreviewStatus.PREVIEW_NOT_POSSIBLE_WRONG_MIME_TYPE,
						isCollaboraEnabled: false,
						mimeType: "application/zip",
						isCollaboraEditable: false,
					});

					const card = wrapper.findComponent(VCard);
					await card.trigger("keydown.enter");

					expect(vi.mocked(downloadFile)).toHaveBeenCalledWith(fileRecordResponse.url, fileRecordResponse.name);
				});
			});

			describe("when mime type is video", () => {
				it("should not trigger any action when card is clicked", async () => {
					const { wrapper } = setup({
						isCollaboraEnabled: false,
						mimeType: "video/mp4",
						isCollaboraEditable: false,
						previewStatus: PreviewStatus.PREVIEW_NOT_POSSIBLE_WRONG_MIME_TYPE,
					});

					const card = wrapper.findComponent(VCard);
					const windowOpenSpy = vi.spyOn(window, "open");

					await card.trigger("click");

					expect(windowOpenSpy).not.toHaveBeenCalled();
					expect(vi.mocked(downloadFile)).not.toHaveBeenCalled();
					expect(openLightBoxMock).not.toHaveBeenCalled();

					windowOpenSpy.mockRestore();
				});

				it("should not trigger any action when enter is pressed", async () => {
					const { wrapper } = setup({
						isCollaboraEnabled: false,
						mimeType: "video/mp4",
						isCollaboraEditable: false,
						previewStatus: PreviewStatus.PREVIEW_NOT_POSSIBLE_WRONG_MIME_TYPE,
					});

					const card = wrapper.findComponent(VCard);
					const windowOpenSpy = vi.spyOn(window, "open");

					await card.trigger("keydown.enter");

					expect(windowOpenSpy).not.toHaveBeenCalled();
					expect(vi.mocked(downloadFile)).not.toHaveBeenCalled();
					expect(openLightBoxMock).not.toHaveBeenCalled();

					windowOpenSpy.mockRestore();
				});
			});

			describe("when collabora feature is not enabled and mime typ is collabora type", () => {
				it("should not add aria label to v-card", () => {
					const { wrapper } = setup({
						isCollaboraEnabled: false,
						mimeType: "application/vnd.oasis.opendocument.text",
						isCollaboraEditable: true,
					});

					const card = wrapper.findComponent(VCard);

					expect(card.attributes("aria-label")).toBe(undefined);
				});

				describe("when card is clicked", () => {
					it("should not open collabora url in new tab", () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: false,
							mimeType: "application/vnd.oasis.opendocument.text",
							isCollaboraEditable: true,
						});
						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						card.trigger("click");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");
						windowOpenSpy.mockRestore();
					});
				});

				describe("when card is focused and enter is pressed", () => {
					it("should not open collabora url in new tab", async () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: false,
							mimeType: "application/vnd.oasis.opendocument.text",
							isCollaboraEditable: true,
						});

						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						await card.trigger("keydown.enter");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");

						windowOpenSpy.mockRestore();
					});
				});
			});

			describe("when collabora feature is enabled and mime typ is not collabora type", () => {
				it("should not add aria label to v-card", () => {
					const { wrapper } = setup({
						isCollaboraEnabled: true,
						mimeType: "application/pdf",
						isCollaboraEditable: false,
					});

					const card = wrapper.findComponent(VCard);

					expect(card.attributes("aria-label")).toBe(undefined);
				});

				describe("when card is clicked", () => {
					it("should not open collabora url in new tab", () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: true,
							mimeType: "application/pdf",
							isCollaboraEditable: false,
						});
						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						card.trigger("click");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");
						windowOpenSpy.mockRestore();
					});
				});

				describe("when card is focused and enter is pressed", () => {
					it("should not open collabora url in new tab", async () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: true,
							mimeType: "application/pdf",
							isCollaboraEditable: false,
						});

						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						await card.trigger("keydown.enter");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");

						windowOpenSpy.mockRestore();
					});
				});
			});

			describe("when collabora feature is not enabled and mime typ is not collabora type", () => {
				it("should not add aria label to v-card", () => {
					const { wrapper } = setup({
						isCollaboraEnabled: false,
						mimeType: "application/pdf",
						isCollaboraEditable: false,
					});

					const card = wrapper.findComponent(VCard);

					expect(card.attributes("aria-label")).toBe(undefined);
				});

				describe("when card is clicked", () => {
					it("should not open collabora url in new tab", () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: false,
							mimeType: "application/pdf",
							isCollaboraEditable: false,
						});
						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						card.trigger("click");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");
						windowOpenSpy.mockRestore();
					});
				});

				describe("when card is focused and enter is pressed", () => {
					it("should not open collabora url in new tab", async () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: false,
							mimeType: "application/pdf",
							isCollaboraEditable: false,
						});

						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						await card.trigger("keydown.enter");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");

						windowOpenSpy.mockRestore();
					});
				});
			});
		});
	});

	describe("when component is in edit mode", () => {
		describe("when file record is not available", () => {
			describe("when upload is successful", () => {
				const setup = () => {
					const element = fileElementResponseFactory.build();

					const fileStorageApiMock = mockComposable(FileStorageApi.useFileStorageApi);
					vi.spyOn(FileStorageApi, "useFileStorageApi").mockReturnValueOnce(fileStorageApiMock);
					fileStorageApiMock.getFileRecordsByParentId.mockReturnValueOnce([]);

					vi.mocked(useBoardAllowedOperations).mockReturnValue({
						allowedOperations: computed(() => ({ createFileElement: true }) as unknown),
					} as ReturnType<typeof useBoardAllowedOperations>);

					const useContentElementStateMock = vi.mocked(useContentElementState);
					const fileContentElement = fileElementResponseFactory.build();
					useContentElementStateMock.mockReturnValueOnce({
						modelValue: ref(fileContentElement),
						computedElement: computed(() => fileContentElement),
					});

					const elementPositionProps = {
						isFirstElement: false,
						isLastElement: true,
						hasMultipleElements: false,
					};
					const { wrapper } = getWrapper({
						element,
						isEditMode: true,
						columnIndex: 0,
						rowIndex: 1,
						elementIndex: 2,
					});

					return {
						wrapper,
						fileStorageApiMock,
						element,
						elementPositionProps,
					};
				};

				it("should be found in dom", () => {
					const { wrapper } = setup();
					expect(wrapper.findComponent(FileContentElement).exists()).toBe(true);
				});

				it("should pass isOutlined prop to v-card", () => {
					const { wrapper } = setup();

					const card = wrapper.findComponent({ ref: "fileContentElement" });

					expect(card.props("variant")).toBe("outlined");
				});

				it("should not render FileContent component", async () => {
					const { wrapper } = setup();

					await nextTick();
					const fileContent = wrapper.findComponent(FileContent);

					expect(fileContent.exists()).toBe(false);
				});

				it("should render FileUpload component", async () => {
					const { wrapper } = setup();

					await nextTick();

					const fileUpload = wrapper.findComponent(FileUpload);
					expect(fileUpload.exists()).toBe(true);
				});

				it("should pass correct props to FileUpload component", async () => {
					const { wrapper, element } = setup();

					await nextTick();

					const props = wrapper.findComponent(FileUpload).props();

					expect(props.elementId).toEqual(element.id);
					expect(props.isEditMode).toBe(true);
				});

				describe("when FileUpload emits upload:file event", () => {
					it("should call upload when FileUpload emits upload:file event", async () => {
						const { wrapper, fileStorageApiMock } = setup();

						await nextTick();

						const fileUpload = wrapper.findComponent(FileUpload);
						fileUpload.vm.$emit("upload:file", { fileName: "mysample.txt" });

						await nextTick();

						expect(fileStorageApiMock.upload).toHaveBeenCalledTimes(1);
					});
				});
			});

			describe("when upload returns error", () => {
				const setup = () => {
					const element = fileElementResponseFactory.build();

					const fileStorageApiMock = mockComposable(FileStorageApi.useFileStorageApi);
					vi.spyOn(FileStorageApi, "useFileStorageApi").mockReturnValueOnce(fileStorageApiMock);
					fileStorageApiMock.upload.mockRejectedValueOnce(new Error("test"));
					fileStorageApiMock.getFileRecordsByParentId.mockReturnValueOnce([]);

					vi.mocked(useBoardAllowedOperations).mockReturnValue({
						allowedOperations: computed(() => ({ createFileElement: true }) as unknown),
					} as ReturnType<typeof useBoardAllowedOperations>);

					const useContentElementStateMock = vi.mocked(useContentElementState);
					const fileContentElement = fileElementResponseFactory.build();
					useContentElementStateMock.mockReturnValueOnce({
						modelValue: ref(fileContentElement),
						computedElement: computed(() => fileContentElement),
					});

					const { wrapper } = getWrapper({
						element,
						isEditMode: true,
						columnIndex: 0,
						rowIndex: 1,
						elementIndex: 2,
					});

					return {
						wrapper,
						element,
					};
				};

				it("should render FileUpload component", async () => {
					const { wrapper } = setup();

					await nextTick();

					const fileUpload = wrapper.findComponent(FileUpload);
					expect(fileUpload.exists()).toBe(true);
				});

				it("should emit delete:element on upload", async () => {
					const { wrapper } = setup();

					const fileUpload = wrapper.findComponent(FileUpload);
					fileUpload.trigger("upload:file", { fileName: "mysample.txt" });

					await nextTick();
					await nextTick();
					await nextTick();

					expect(wrapper.emitted("delete:element")).toHaveLength(1);
				});
			});
		});

		describe("when file record is available", () => {
			const setup = (props?: {
				scanStatus?: FileRecordScanStatus;
				previewStatus?: PreviewStatus;
				isUploading?: boolean;
				isCollaboraEnabled?: boolean;
				mimeType?: string;
				isCollaboraEditable?: boolean;
			}) => {
				const element = fileElementResponseFactory.build();
				const fileRecordResponse = fileRecordFactory.build({
					securityCheckStatus: props?.scanStatus ?? FileRecordScanStatus.PENDING,
					previewStatus: props?.previewStatus ?? PreviewStatus.PREVIEW_POSSIBLE,
					isUploading: props?.isUploading,
					mimeType: props?.mimeType ?? "application/pdf",
					isCollaboraEditable: props?.isCollaboraEditable ?? false,
				});

				const fileStorageApiMock = mockComposable(FileStorageApi.useFileStorageApi);
				vi.spyOn(FileStorageApi, "useFileStorageApi").mockReturnValueOnce(fileStorageApiMock);
				fileStorageApiMock.getFileRecordsByParentId.mockReturnValueOnce([fileRecordResponse]);

				const expectedFileProperties: FileProperties = {
					name: fileRecordResponse.name,
					isDownloadAllowed: true,
					url: fileRecordResponse.url,
					previewUrl: convertDownloadToPreviewUrl(fileRecordResponse.url, PreviewWidth._500),
					size: fileRecordResponse.size,
					previewStatus: fileRecordResponse.previewStatus,
					element,
					mimeType: fileRecordResponse.mimeType,
					isCollaboraEditable: fileRecordResponse.isCollaboraEditable,
				};
				vi.mocked(useBoardAllowedOperations).mockReturnValue({
					allowedOperations: computed(() => ({ createFileElement: true }) as unknown),
				} as ReturnType<typeof useBoardAllowedOperations>);

				const useContentElementStateMock = vi.mocked(useContentElementState);
				const fileContentElement = fileElementResponseFactory.build();
				useContentElementStateMock.mockReturnValueOnce({
					modelValue: ref(fileContentElement),
					computedElement: computed(() => fileContentElement),
				});

				const { wrapper, menu } = getWrapper({
					element,
					isEditMode: true,
					columnIndex: 0,
					rowIndex: 1,
					elementIndex: 2,
					isCollaboraEnabled: props?.isCollaboraEnabled,
				});

				return {
					wrapper,
					fileStorageApiMock,
					fileRecordResponse,
					element,
					expectedFileProperties,
					menu,
				};
			};

			it("should pass isOutlined prop to v-card", () => {
				const { wrapper } = setup();

				const card = wrapper.findComponent({ ref: "fileContentElement" });

				expect(card.props("variant")).toBe("outlined");
			});

			it("should set edit-mode marker class on v-card", () => {
				const { wrapper } = setup();

				const card = wrapper.findComponent({ ref: "fileContentElement" });

				expect(card.classes()).toContain("content-element-card-edit-mode");
			});

			it("should not open pdf url when card is clicked in edit mode", async () => {
				const { wrapper } = setup({
					isCollaboraEnabled: false,
					mimeType: "application/pdf",
					isCollaboraEditable: false,
				});

				const card = wrapper.findComponent(VCard);
				const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(vi.fn());

				await card.trigger("click");

				expect(windowOpenSpy).not.toHaveBeenCalled();
				windowOpenSpy.mockRestore();
			});

			it("should not open pdf url when enter is pressed in edit mode", async () => {
				const { wrapper } = setup({
					isCollaboraEnabled: false,
					mimeType: "application/pdf",
					isCollaboraEditable: false,
				});

				const card = wrapper.findComponent(VCard);
				const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(vi.fn());

				await card.trigger("keydown.enter");

				expect(windowOpenSpy).not.toHaveBeenCalled();
				windowOpenSpy.mockRestore();
			});

			it("should not download file when card is clicked in edit mode", async () => {
				const { wrapper } = setup({
					previewStatus: PreviewStatus.PREVIEW_NOT_POSSIBLE_WRONG_MIME_TYPE,
					isCollaboraEnabled: false,
					mimeType: "application/zip",
					isCollaboraEditable: false,
				});

				const card = wrapper.findComponent(VCard);

				await card.trigger("click");

				expect(vi.mocked(downloadFile)).not.toHaveBeenCalled();
			});

			it("should not download file when enter is pressed in edit mode", async () => {
				const { wrapper } = setup({
					previewStatus: PreviewStatus.PREVIEW_NOT_POSSIBLE_WRONG_MIME_TYPE,
					isCollaboraEnabled: false,
					mimeType: "application/zip",
					isCollaboraEditable: false,
				});

				const card = wrapper.findComponent(VCard);

				await card.trigger("keydown.enter");

				expect(vi.mocked(downloadFile)).not.toHaveBeenCalled();
			});

			describe("when v-card emits keydown.down event", () => {
				it("should emit move-keyboard:edit event", async () => {
					const { wrapper } = setup();

					const card = wrapper.findComponent({ ref: "fileContentElement" });
					card.vm.$emit(
						"keydown",
						new KeyboardEvent("keydown", {
							key: "ArrowDown",
							keyCode: 40,
						})
					);

					await nextTick();
					await nextTick();

					expect(wrapper.emitted("move-keyboard:edit")).toHaveLength(1);
				});
			});

			describe("when v-card emits keydown.up event", () => {
				it("should emit move-keyboard:edit event", async () => {
					const { wrapper } = setup();

					const card = wrapper.findComponent({ ref: "fileContentElement" });
					card.vm.$emit(
						"keydown",
						new KeyboardEvent("keydown", {
							key: "ArrowUp",
							keyCode: 38,
						})
					);

					await nextTick();
					await nextTick();

					expect(wrapper.emitted("move-keyboard:edit")).toHaveLength(1);
				});
			});

			describe("when no virus is detected", () => {
				it("should be found in dom", () => {
					const { wrapper } = setup();

					const fileContentElement = wrapper.findComponent(FileContentElement);

					expect(fileContentElement.exists()).toBe(true);
				});

				it("should call fetchFile", async () => {
					const { fileStorageApiMock } = setup();

					await nextTick();

					expect(fileStorageApiMock.fetchFiles).toHaveBeenCalledTimes(1);
				});

				it("should pass correct fileProperties to FileContent", async () => {
					const { wrapper, expectedFileProperties } = setup();
					await nextTick();

					const fileProperties = wrapper.findComponent(FileContent).props("fileProperties");

					expect(fileProperties).toEqual(expectedFileProperties);
				});

				it("should call fetchFile when FileContent emits fetch:file event", async () => {
					const { wrapper, fileStorageApiMock } = setup();

					await nextTick();

					expect(fileStorageApiMock.fetchFiles).toHaveBeenCalledTimes(1);

					const fileContent = wrapper.findComponent(FileContent);
					fileContent.vm.$emit("fetch:file");

					await nextTick();

					expect(fileStorageApiMock.fetchFiles).toHaveBeenCalledTimes(2);
				});

				describe("when file is uploaded", () => {
					it("should render FileContent component", async () => {
						const { wrapper } = setup();

						await nextTick();

						const fileContent = wrapper.findComponent(FileContent);

						expect(fileContent.exists()).toBe(true);
					});

					it("should not render File Upload component", async () => {
						const { wrapper } = setup();
						await nextTick();

						const fileUpload = wrapper.findComponent(FileUpload);
						expect(fileUpload.exists()).toBe(false);
					});
				});

				describe("when file is uploading", () => {
					it("should render File Upload component", async () => {
						const { wrapper } = setup({ isUploading: true });
						await nextTick();

						const fileUpload = wrapper.findComponent(FileUpload);
						expect(fileUpload.exists()).toBe(true);
					});

					it("should not render FileContent component", async () => {
						const { wrapper } = setup({ isUploading: true });

						await nextTick();

						const fileContent = wrapper.findComponent(FileContent);

						expect(fileContent.exists()).toBe(false);
					});
				});
			});

			describe("when a virus is detected", () => {
				it("should pass correct props to FileContent component", async () => {
					const { wrapper, expectedFileProperties } = setup({
						scanStatus: FileRecordScanStatus.BLOCKED,
						previewStatus: PreviewStatus.PREVIEW_NOT_POSSIBLE_SCAN_STATUS_BLOCKED,
					});
					await nextTick();

					const fileProperties = wrapper.findComponent(FileContent).props("fileProperties");

					expectedFileProperties.isDownloadAllowed = false;
					expectedFileProperties.previewUrl = undefined;
					expect(fileProperties).toEqual(expectedFileProperties);
				});
			});

			describe("when collabora feature is enabled and mime typ is collabora type", () => {
				it("should add aria label to v-card", () => {
					const { wrapper } = setup({
						isCollaboraEnabled: true,
						mimeType: "application/vnd.oasis.opendocument.text",
						isCollaboraEditable: true,
					});

					const card = wrapper.findComponent(VCard);

					expect(card.attributes("aria-label")).toBe("components.cardElement.fileElement.openOfficeDocument");
				});

				it("should pass collabora href to file content", () => {
					const { wrapper, fileRecordResponse } = setup({
						isCollaboraEnabled: true,
						mimeType: "application/vnd.oasis.opendocument.text",
						isCollaboraEditable: true,
					});

					const fileContent = wrapper.findComponent(FileContent);

					expect(fileContent.props("collaboraHref")).toBe(`/collabora/${fileRecordResponse.id}?edit=true`);
				});

				it("should open collabora url in new tab when file content emits activate", async () => {
					const { wrapper, fileRecordResponse } = setup({
						isCollaboraEnabled: true,
						mimeType: "application/vnd.oasis.opendocument.text",
						isCollaboraEditable: true,
					});

					const windowOpenMock = vi.fn();
					const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

					wrapper.findComponent(FileContent).vm.$emit("activate");

					expect(windowOpenSpy).toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}?edit=true`, "_blank");

					windowOpenSpy.mockRestore();
				});

				describe("when card is clicked", () => {
					it("should not open collabora url in new tab", () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: true,
							mimeType: "application/vnd.oasis.opendocument.text",
							isCollaboraEditable: true,
						});
						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						card.trigger("click");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}?edit=true`, "_blank");
						windowOpenSpy.mockRestore();
					});
				});

				describe("when card is focused and enter is pressed", () => {
					it("should not open collabora url in new tab", async () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: true,
							mimeType: "application/vnd.oasis.opendocument.text",
							isCollaboraEditable: true,
						});

						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						await card.trigger("keydown.enter");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}?edit=true`, "_blank");

						windowOpenSpy.mockRestore();
					});
				});
			});

			describe("when collabora feature is not enabled and mime typ is collabora type", () => {
				it("should not add aria label to v-card", () => {
					const { wrapper } = setup({
						isCollaboraEnabled: false,
						mimeType: "application/vnd.oasis.opendocument.text",
						isCollaboraEditable: true,
					});

					const card = wrapper.findComponent(VCard);

					expect(card.attributes("aria-label")).toBe(undefined);
				});

				describe("when card is clicked", () => {
					it("should not open collabora url in new tab", () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: false,
							mimeType: "application/vnd.oasis.opendocument.text",
							isCollaboraEditable: true,
						});
						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						card.trigger("click");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");
						windowOpenSpy.mockRestore();
					});
				});

				describe("when card is focused and enter is pressed", () => {
					it("should not open collabora url in new tab", async () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: false,
							mimeType: "application/vnd.oasis.opendocument.text",
							isCollaboraEditable: true,
						});

						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						await card.trigger("keydown.enter");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");

						windowOpenSpy.mockRestore();
					});
				});
			});

			describe("when collabora feature is enabled and mime typ is not collabora type", () => {
				it("should not add aria label to v-card", () => {
					const { wrapper } = setup({
						isCollaboraEnabled: true,
						mimeType: "application/pdf",
						isCollaboraEditable: false,
					});

					const card = wrapper.findComponent(VCard);

					expect(card.attributes("aria-label")).toBe(undefined);
				});

				describe("when card is clicked", () => {
					it("should not open collabora url in new tab", () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: true,
							mimeType: "application/pdf",
							isCollaboraEditable: false,
						});
						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						card.trigger("click");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");
						windowOpenSpy.mockRestore();
					});
				});

				describe("when card is focused and enter is pressed", () => {
					it("should not open collabora url in new tab", async () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: true,
							mimeType: "application/pdf",
							isCollaboraEditable: false,
						});

						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						await card.trigger("keydown.enter");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");

						windowOpenSpy.mockRestore();
					});
				});
			});

			describe("when collabora feature is not enabled and mime typ is not collabora type", () => {
				it("should not add aria label to v-card", () => {
					const { wrapper } = setup({
						isCollaboraEnabled: false,
						mimeType: "application/pdf",
						isCollaboraEditable: false,
					});

					const card = wrapper.findComponent(VCard);

					expect(card.attributes("aria-label")).toBe(undefined);
				});

				describe("when card is clicked", () => {
					it("should not open collabora url in new tab", () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: false,
							mimeType: "application/pdf",
							isCollaboraEditable: false,
						});
						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						card.trigger("click");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");
						windowOpenSpy.mockRestore();
					});
				});

				describe("when card is focused and enter is pressed", () => {
					it("should not open collabora url in new tab", async () => {
						const { wrapper, fileRecordResponse } = setup({
							isCollaboraEnabled: false,
							mimeType: "application/pdf",
							isCollaboraEditable: false,
						});

						const card = wrapper.findComponent(VCard);

						const windowOpenMock = vi.fn();
						const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(windowOpenMock);

						await card.trigger("keydown.enter");

						expect(windowOpenSpy).not.toHaveBeenCalledWith(`/collabora/${fileRecordResponse.id}`, "_blank");

						windowOpenSpy.mockRestore();
					});
				});
			});
		});
	});

	describe("file alerts", () => {
		const setup = () => {
			const element = fileElementResponseFactory.build();

			const fileStorageApiMock = mockComposable(FileStorageApi.useFileStorageApi);
			vi.spyOn(FileStorageApi, "useFileStorageApi").mockReturnValueOnce(fileStorageApiMock);
			fileStorageApiMock.getFileRecordsByParentId.mockReturnValueOnce([]);

			vi.mocked(useBoardAllowedOperations).mockReturnValue({
				allowedOperations: computed(() => ({ createFileElement: true }) as unknown),
			} as ReturnType<typeof useBoardAllowedOperations>);

			const useContentElementStateMock = vi.mocked(useContentElementState);
			const fileContentElement = fileElementResponseFactory.build();
			useContentElementStateMock.mockReturnValueOnce({
				modelValue: ref(fileContentElement),
				computedElement: computed(() => fileContentElement),
			});

			const { wrapper, mockedAlerts } = getWrapper({
				element,
				isEditMode: true,
				columnIndex: 0,
				rowIndex: 1,
				elementIndex: 2,
			});

			return {
				wrapper,
				mockedAlerts,
				fileStorageApiMock,
			};
		};

		it("should pass alerts to FileAlert", () => {
			const { wrapper, mockedAlerts } = setup();

			const fileAlert = wrapper.findComponent(FileAlerts);

			expect(fileAlert.props()).toEqual({
				alerts: mockedAlerts,
			});
		});

		describe("when file alerts emits on-status-reload", () => {
			it("should fetch file", async () => {
				const { wrapper, fileStorageApiMock } = setup();

				const fileAlert = wrapper.findComponent(FileAlerts);

				await fileAlert.vm.$emit("on-status-reload");

				expect(fileStorageApiMock.fetchFiles).toHaveBeenCalledTimes(2);
			});
		});
	});

	describe("beforeunload warning", () => {
		const setup = () => {
			const element = fileElementResponseFactory.build();

			let resolveUpload!: () => void;
			const uploadPromise = new Promise<void>((resolve) => {
				resolveUpload = resolve;
			});

			const fileStorageApiMock = mockComposable(FileStorageApi.useFileStorageApi, {
				upload: vi.fn().mockReturnValue(uploadPromise),
				getFileRecordsByParentId: vi.fn().mockReturnValueOnce([]),
			});
			vi.spyOn(FileStorageApi, "useFileStorageApi").mockReturnValueOnce(fileStorageApiMock);

			vi.mocked(useBoardAllowedOperations).mockReturnValue({
				allowedOperations: computed(() => ({ createFileElement: true }) as unknown),
			} as ReturnType<typeof useBoardAllowedOperations>);

			const useContentElementStateMock = vi.mocked(useContentElementState);
			const fileContentElement = fileElementResponseFactory.build();
			useContentElementStateMock.mockReturnValueOnce({
				modelValue: ref(fileContentElement),
				computedElement: computed(() => fileContentElement),
			});

			const { wrapper } = getWrapper({
				element,
				isEditMode: true,
				columnIndex: 0,
				rowIndex: 1,
				elementIndex: 2,
			});

			const startLocalUpload = async () => {
				wrapper.findComponent(FileUpload).vm.$emit("upload:file", { fileName: "sample.txt" });
				await nextTick();
			};

			const finishLocalUpload = async () => {
				resolveUpload();
				await flushPromises();
			};

			const dispatchBeforeUnload = () => {
				const beforeUnloadEvent = new Event("beforeunload");
				const preventDefaultSpy = vi.fn();
				beforeUnloadEvent.preventDefault = preventDefaultSpy;
				window.dispatchEvent(beforeUnloadEvent);

				return preventDefaultSpy;
			};

			return { wrapper, startLocalUpload, finishLocalUpload, dispatchBeforeUnload };
		};

		it("should warn before leaving the page while a local upload is in progress", async () => {
			const { startLocalUpload, dispatchBeforeUnload, finishLocalUpload } = setup();
			await flushPromises();
			await startLocalUpload();

			const preventDefaultSpy = dispatchBeforeUnload();

			expect(preventDefaultSpy).toHaveBeenCalled();

			await finishLocalUpload();
		});

		it("should not warn before leaving the page when no local upload is in progress", async () => {
			const { dispatchBeforeUnload } = setup();
			await flushPromises();

			const preventDefaultSpy = dispatchBeforeUnload();

			expect(preventDefaultSpy).not.toHaveBeenCalled();
		});

		it("should stop warning once the local upload has finished", async () => {
			const { startLocalUpload, finishLocalUpload, dispatchBeforeUnload } = setup();
			await flushPromises();
			await startLocalUpload();

			await finishLocalUpload();
			const preventDefaultSpy = dispatchBeforeUnload();

			expect(preventDefaultSpy).not.toHaveBeenCalled();
		});
	});
});
