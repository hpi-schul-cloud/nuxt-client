import { MetaTagResult, useMetaTagExtractorApi } from "../composables/MetaTagExtractorApi.composable";
import LinkContentElementCreate from "./LinkContentElementCreate.vue";
import LinkContentElementDisplay from "./LinkContentElementDisplay.vue";
import { FilePreviewStatus } from "@/types/file/File";
import * as confirmDialogUtils from "@/utils/confirmation-dialog.utils";
import * as fileHelper from "@/utils/fileHelper";
import { fileRecordFactory, mockComposable, ObjectIdMock } from "@@/tests/test-utils";
import { linkElementContentFactory } from "@@/tests/test-utils/factory/linkElementContentFactory";
import { linkElementResponseFactory } from "@@/tests/test-utils/factory/linkElementResponseFactory";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { FileRecordParentType } from "@api-file-storage";
import { LinkElementContent, LinkElementResponse } from "@api-server";
import {
	canManageLinkElements,
	useBoardAllowedOperations,
	useBoardFocusHandler,
	useContentElementState,
} from "@data-board";
import { useFileStorageApi } from "@data-file";
import { LinkContentElement } from "@feature-board-link-element";
import { mdiLink } from "@icons/material";
import { BoardMenu, EmptyElement } from "@ui-board";
import { KebabMenuActionDelete, KebabMenuActionMoveDown, KebabMenuActionMoveUp } from "@ui-kebab-menu";
import { useElementFocus } from "@util-board";
import { shallowMount } from "@vue/test-utils";
import { Mocked } from "vitest";
import { computed, nextTick, ref } from "vue";

vi.mock("@data-board");
vi.mock("../composables/MetaTagExtractorApi.composable");
vi.mock("@data-file");
vi.mock("@/utils/fileHelper");
vi.mock("@util-board");

const mockedUseContentElementState = vi.mocked(useContentElementState);
let useElementFocusMock: Mocked<ReturnType<typeof useElementFocus>>;

let defaultElement = linkElementResponseFactory.build();

describe("LinkContentElement", () => {
	let useBoardFocusHandlerMock: Mocked<ReturnType<typeof useBoardFocusHandler>>;
	let useMetaTagExtractorApiMock: Mocked<ReturnType<typeof useMetaTagExtractorApi>>;
	let useFileStorageApiMock: Pick<Mocked<ReturnType<typeof useFileStorageApi>>, "uploadFromUrl">;
	let onFocusReceivedCallback: (() => void) | undefined;

	beforeAll(() => {
		Object.defineProperty(URL, "canParse", {
			value: vi.fn().mockReturnValue(true),
		});
	});

	beforeEach(async () => {
		const actual = await vi.importActual<typeof import("@data-board")>("@data-board");
		vi.mocked(canManageLinkElements).mockImplementation(actual.canManageLinkElements);
	});

	beforeEach(() => {
		onFocusReceivedCallback = undefined;
		useElementFocusMock = mockComposable(useElementFocus, { focusNodeFromHash: vi.fn() });

		useBoardFocusHandlerMock = {
			isAnythingFocused: ref(false),
			setFocus: vi.fn(),
			forceFocus: vi.fn(),
		};
		useMetaTagExtractorApiMock = {
			getMetaTags: vi.fn(),
		};
		useFileStorageApiMock = {
			uploadFromUrl: vi.fn(),
		};

		vi.mocked(useElementFocus).mockReturnValue(useElementFocusMock);
		vi.mocked(useBoardFocusHandler).mockImplementation(
			(_id?: unknown, _element?: unknown, onFocusReceived?: () => void) => {
				if (onFocusReceived !== undefined) {
					onFocusReceivedCallback = onFocusReceived;
				}
				return useBoardFocusHandlerMock;
			}
		);
		vi.mocked(useMetaTagExtractorApi).mockReturnValue(useMetaTagExtractorApiMock);
		vi.mocked(useFileStorageApi).mockReturnValue(
			useFileStorageApiMock as unknown as ReturnType<typeof useFileStorageApi>
		);
		vi.mocked(useBoardAllowedOperations).mockReturnValue({
			allowedOperations: computed(() => ({ updateElement: true }) as unknown),
		} as ReturnType<typeof useBoardAllowedOperations>);
		vi.mocked(fileHelper.isPreviewPossible).mockReturnValue(true);
		vi.mocked(fileHelper.convertDownloadToPreviewUrl).mockReturnValue(
			"https://some.schulcloud.de/my-upload-preview-image.jpg"
		);

		defaultElement = linkElementResponseFactory.build();
		vi.useFakeTimers();
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	const getWrapper = (props: {
		element: LinkElementResponse;
		isEditMode: boolean;
		isDetailView: boolean;
		isNotFirstElement?: boolean;
		isNotLastElement?: boolean;
		columnIndex: number;
		rowIndex: number;
		elementIndex: number;
	}) => {
		const wrapper = shallowMount(LinkContentElement, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
			},
			props: { ...props },
		});

		return { wrapper };
	};

	const setupWrapper = (
		options: {
			content?: LinkElementContent;
			isEditMode: boolean;
			isDetailView?: boolean;
			isNotFirstElement?: boolean;
			isNotLastElement?: boolean;
		} = {
			content: undefined,
			isEditMode: true,
			isDetailView: false,
			isNotFirstElement: true,
			isNotLastElement: true,
		}
	) => {
		const element = {
			...defaultElement,
			content: linkElementContentFactory.build({
				url: undefined,
				title: "test-title",
				...options.content,
			}),
		};

		const modelValueRef = ref(element.content);
		mockedUseContentElementState.mockReturnValue({
			modelValue: modelValueRef,
			computedElement: computed(() => element),
		});

		useMetaTagExtractorApiMock.getMetaTags.mockResolvedValue({
			url: "https://imagestock.com/great-article",
			title: "Super duper mega page title",
			description: "This page is sooo cool!",
			originalImageUrl: "https://imagestock.com/great-image.jpg",
			imageUrl: "https://imagestock.com/great-image.jpg",
		});

		const mockFileRecord = fileRecordFactory.build({
			url: "https://some.schulcloud.de/my-upload-image.jpg",
			previewStatus: FilePreviewStatus.PREVIEW_POSSIBLE,
		});

		useFileStorageApiMock.uploadFromUrl.mockResolvedValue(mockFileRecord);

		const { wrapper } = getWrapper({
			element,
			isEditMode: options.isEditMode,
			isDetailView: false,
			isNotFirstElement: true,
			isNotLastElement: true,
			columnIndex: 0,
			rowIndex: 1,
			elementIndex: 2,
		});

		return {
			element,
			wrapper,
			modelValueRef,
		};
	};

	describe("when content url is undefined", () => {
		it("should not render LinkContentElementDisplay", () => {
			const { wrapper } = setupWrapper({ isEditMode: true });

			expect(wrapper.findComponent(LinkContentElementDisplay).exists()).toBe(false);
		});

		it("should not have an aria-label", () => {
			const { wrapper } = setupWrapper({ isEditMode: true });

			const linkElement = wrapper.find('[data-testid="board-link-element"]');

			expect(linkElement.attributes("aria-label")).toBeUndefined();
		});

		describe("when element is in view mode", () => {
			it("should render EmptyElement", () => {
				const { wrapper } = setupWrapper({ isEditMode: false });

				const element = wrapper.findComponent(EmptyElement);
				expect(element.exists()).toBe(true);
				expect(element.props("icon")).toBe(mdiLink);
				expect(element.props("title")).toBe("components.cardElement.LinkElement.noLink");
			});

			it("should not render card or empty element when user has no edit permissions", () => {
				vi.mocked(useBoardAllowedOperations).mockReturnValue({
					allowedOperations: computed(() => ({ updateElement: false }) as unknown),
				} as ReturnType<typeof useBoardAllowedOperations>);

				const { wrapper } = setupWrapper({ isEditMode: false });

				expect(wrapper.find('[data-testid="board-link-element"]').exists()).toBe(false);
				expect(wrapper.findComponent(EmptyElement).exists()).toBe(false);
			});

			it("should not render the element menu", () => {
				const { wrapper } = setupWrapper({ isEditMode: false });

				expect(wrapper.findComponent(BoardMenu).exists()).toBe(false);
			});
		});

		describe("when element is in edit mode", () => {
			it("should render LinkContentElementCreate with an empty existing-url", () => {
				const { wrapper } = setupWrapper({ isEditMode: true });

				const linkCreate = wrapper.findComponent(LinkContentElementCreate);

				expect(linkCreate.exists()).toBe(true);
				expect(linkCreate.props().existingUrl).toBe("");
			});

			it("should render the element menu", () => {
				const { wrapper } = setupWrapper({ isEditMode: true });

				expect(wrapper.findComponent(BoardMenu).exists()).toBe(true);
			});

			it.each(["up", "down"])(
				"should not emit 'move-keyboard:edit' when arrow key %s is pressed and no url exists",
				async (key) => {
					const { wrapper } = setupWrapper({ isEditMode: true });

					await wrapper.findComponent('[data-testid="board-link-element"]').trigger(`keydown.${key}`);

					expect(wrapper.emitted()).not.toHaveProperty("move-keyboard:edit");
				}
			);
		});
	});

	describe("when content url is defined", () => {
		it("should have the correct aria-label", () => {
			const linkElementContent = linkElementContentFactory.build();
			const { wrapper, element } = setupWrapper({
				content: linkElementContent,
				isEditMode: true,
			});

			const linkElement = wrapper.findComponent('[data-testid="board-link-element"]');

			expect(linkElement.attributes("aria-label")).toEqual(`${element.content.url}, common.ariaLabel.newTab`);
		});

		describe("when the url has an internationalized hostname", () => {
			const content = linkElementContentFactory.build({ url: "https://www.xn--schwierige-schler-g3b.net/sevo/" });

			it("should have an aria-label with the readable hostname", () => {
				const { wrapper } = setupWrapper({ content, isEditMode: false });

				const linkElement = wrapper.findComponent('[data-testid="board-link-element"]');

				expect(linkElement.attributes("aria-label")).toEqual(
					"https://www.schwierige-schüler.net/sevo/, common.ariaLabel.newTab"
				);
			});

			it("should keep the stored url as link target", () => {
				const { wrapper } = setupWrapper({ content, isEditMode: false });

				const linkElement = wrapper.findComponent('[data-testid="board-link-element"]');

				expect(linkElement.attributes("href")).toEqual("https://www.xn--schwierige-schler-g3b.net/sevo/");
			});

			it("should render LinkContentElementCreate with the readable url for editing", () => {
				const { wrapper } = setupWrapper({ content, isEditMode: true });

				const linkCreate = wrapper.findComponent(LinkContentElementCreate);

				expect(linkCreate.props().existingUrl).toEqual("https://www.schwierige-schüler.net/sevo/");
			});
		});

		describe("when element is in edit mode", () => {
			it("should render LinkContentElementCreate with the existing url for editing", () => {
				const linkElementContent = linkElementContentFactory.build();
				const { wrapper, element } = setupWrapper({
					content: linkElementContent,
					isEditMode: true,
				});

				const linkCreate = wrapper.findComponent(LinkContentElementCreate);

				expect(linkCreate.exists()).toBe(true);
				expect(linkCreate.props().existingUrl).toEqual(element.content.url);
			});

			it("should not render LinkContentElementDisplay", () => {
				const linkElementContent = linkElementContentFactory.build();
				const { wrapper } = setupWrapper({
					content: linkElementContent,
					isEditMode: true,
				});

				expect(wrapper.findComponent(LinkContentElementDisplay).exists()).toBe(false);
			});

			it("should not have href and target attributes", () => {
				// The card should not be a link in edit mode otherwise the three dot menu would not be accessible for screen readers,
				// because of nested interactive elements
				const linkElementContent = linkElementContentFactory.build();
				const { wrapper } = setupWrapper({
					content: linkElementContent,
					isEditMode: true,
				});
				const linkElement = wrapper.findComponent('[data-testid="board-link-element"]');

				expect(linkElement.attributes("href")).toBeUndefined();
				expect(linkElement.attributes("target")).toBeUndefined();
			});

			it.each(["click", "keydown.enter", "keydown.space"])("should not open a new tab on %s", async (event) => {
				vi.spyOn(globalThis, "open").mockImplementation(() => null);

				const linkElementContent = linkElementContentFactory.build();
				const { wrapper } = setupWrapper({
					content: linkElementContent,
					isEditMode: true,
				});

				await wrapper.findComponent('[data-testid="board-link-element"]').trigger(event);

				expect(window.open).not.toHaveBeenCalled();
			});

			it.each(["up", "down"])(
				"should emit 'move-keyboard:edit' when arrow key %s is pressed and a url exists",
				async (key) => {
					const linkElementContent = linkElementContentFactory.build();
					const { wrapper } = setupWrapper({
						content: linkElementContent,
						isEditMode: true,
					});

					await wrapper.findComponent('[data-testid="board-link-element"]').trigger(`keydown.${key}`);

					expect(wrapper.emitted()).toHaveProperty("move-keyboard:edit");
				}
			);

			describe("element menu", () => {
				it("should render the element menu", () => {
					const linkElementContent = linkElementContentFactory.build();
					const { wrapper } = setupWrapper({
						content: linkElementContent,
						isEditMode: true,
					});

					expect(wrapper.findComponent(BoardMenu).exists()).toBe(true);
				});

				it("should emit 'move-down:edit' when move down is clicked", async () => {
					const linkElementContent = linkElementContentFactory.build();
					const { wrapper } = setupWrapper({
						content: linkElementContent,
						isEditMode: true,
					});

					await wrapper.findComponent(KebabMenuActionMoveDown).trigger("click");

					expect(wrapper.emitted()).toHaveProperty("move-down:edit");
				});

				it("should emit 'move-up:edit' when move up is clicked", async () => {
					const linkElementContent = linkElementContentFactory.build();
					const { wrapper } = setupWrapper({
						content: linkElementContent,
						isEditMode: true,
					});

					await wrapper.findComponent(KebabMenuActionMoveUp).trigger("click");

					expect(wrapper.emitted()).toHaveProperty("move-up:edit");
				});

				it("should emit 'delete:element' when delete is clicked", async () => {
					vi.spyOn(confirmDialogUtils, "askDeletionForType").mockResolvedValue(true);
					const linkElementContent = linkElementContentFactory.build();
					const { wrapper } = setupWrapper({
						content: linkElementContent,
						isEditMode: true,
					});

					await wrapper.findComponent(KebabMenuActionDelete).trigger("click");

					expect(wrapper.emitted()).toHaveProperty("delete:element");
				});
			});
		});

		describe("when element is in view mode", () => {
			it("should render LinkContentElementDisplay with correct props", () => {
				const linkElementContent = linkElementContentFactory.build();
				const { wrapper, element } = setupWrapper({
					content: linkElementContent,
					isEditMode: false,
				});

				const linkDisplay = wrapper.findComponent(LinkContentElementDisplay);

				expect(linkDisplay.props().url).toEqual(element.content.url);
				expect(linkDisplay.props().title).toEqual(element.content.title);
				expect(linkDisplay.props().isEditMode).toEqual(false);
			});

			it("should not render LinkContentElementCreate", () => {
				const linkElementContent = linkElementContentFactory.build();
				const { wrapper } = setupWrapper({
					content: linkElementContent,
					isEditMode: false,
				});

				expect(wrapper.findComponent(LinkContentElementCreate).exists()).toBe(false);
			});

			it("should have href and target attributes for native navigation", () => {
				const linkElementContent = linkElementContentFactory.build();
				const { wrapper } = setupWrapper({
					content: linkElementContent,
					isEditMode: false,
				});
				const linkElement = wrapper.findComponent('[data-testid="board-link-element"]');

				expect(linkElement.attributes("href")).toBe(linkElementContent.url);
				expect(linkElement.attributes("target")).toBe("_blank");
			});

			it.each(["up", "down"])(
				"should not emit 'move-keyboard:edit' when arrow key %s is pressed in view mode",
				async (key) => {
					const linkElementContent = linkElementContentFactory.build();
					const { wrapper } = setupWrapper({
						content: linkElementContent,
						isEditMode: false,
					});

					await wrapper.findComponent('[data-testid="board-link-element"]').trigger(`keydown.${key}`);

					expect(wrapper.emitted()).not.toHaveProperty("move-keyboard:edit");
				}
			);

			describe("when the link references a different page", () => {
				it("should open in a new tab", () => {
					const url = new URL("https://dbildungscloud.test/path");
					const linkElementContent = linkElementContentFactory.build({ url: url.toString() });
					Object.defineProperty(window, "location", {
						get: () => ({ host: url.host, pathname: "/otherPath" }),
					});

					const { wrapper } = setupWrapper({ content: linkElementContent, isEditMode: false });

					expect(wrapper.findComponent('[data-testid="board-link-element"]').attributes("target")).toEqual("_blank");
				});
			});
		});

		describe("when the link points to a card on another board", () => {
			const setup = (isEditMode: boolean) => {
				const currentBoardId = ObjectIdMock();
				const otherBoardId = ObjectIdMock();
				const cardId = ObjectIdMock();
				const url = new URL(`https://dbildungscloud.test/boards/${otherBoardId}#card-${cardId}`);
				const linkElementContent = linkElementContentFactory.build({ url: url.toString() });
				Object.defineProperty(window, "location", {
					get: () => ({
						host: url.host,
						pathname: `/boards/${currentBoardId}`,
						hash: "",
						href: `https://dbildungscloud.test/boards/${currentBoardId}`,
					}),
				});

				const { wrapper } = setupWrapper({ content: linkElementContent, isEditMode });

				return { wrapper };
			};

			describe("when element is in view mode", () => {
				it("should open in the same tab", () => {
					const { wrapper } = setup(false);

					expect(wrapper.findComponent('[data-testid="board-link-element"]').attributes("target")).toEqual("_self");
				});

				it("should not focus a card on the current board when clicked", async () => {
					const { wrapper } = setup(false);

					await wrapper.findComponent('[data-testid="board-link-element"]').trigger("click");

					expect(useElementFocusMock.focusNodeFromHash).not.toHaveBeenCalled();
				});
			});

			describe("when element is in edit mode", () => {
				it("should not have href and target attributes", () => {
					const { wrapper } = setup(true);
					const linkElement = wrapper.findComponent('[data-testid="board-link-element"]');

					expect(linkElement.attributes("href")).toBeUndefined();
					expect(linkElement.attributes("target")).toBeUndefined();
				});

				it("should not focus a card when clicked", async () => {
					const { wrapper } = setup(true);

					await wrapper.findComponent('[data-testid="board-link-element"]').trigger("click");

					expect(useElementFocusMock.focusNodeFromHash).not.toHaveBeenCalled();
				});
			});
		});

		describe("when the link points to a card on the same board", () => {
			const setup = (isEditMode: boolean) => {
				const boardId = ObjectIdMock();
				const cardId = ObjectIdMock();
				const url = new URL(`https://dbildungscloud.test/boards/${boardId}#card-${cardId}`);
				const linkElementContent = linkElementContentFactory.build({ url: url.toString() });
				Object.defineProperty(window, "location", {
					get: () => ({
						host: url.host,
						pathname: url.pathname,
						hash: url.hash,
						href: url.href,
					}),
				});

				const { wrapper } = setupWrapper({ content: linkElementContent, isEditMode });

				return { wrapper };
			};

			describe("when element is in view mode", () => {
				it("should open in the same tab", () => {
					const { wrapper } = setup(false);

					expect(wrapper.findComponent('[data-testid="board-link-element"]').attributes("target")).toEqual("_self");
				});

				it("should focus the linked card when clicked", async () => {
					const { wrapper } = setup(false);

					await wrapper.findComponent('[data-testid="board-link-element"]').trigger("click");

					expect(useElementFocusMock.focusNodeFromHash).toHaveBeenCalled();
				});
			});

			describe("when element is in edit mode", () => {
				it("should not have href and target attributes", () => {
					const { wrapper } = setup(true);
					const linkElement = wrapper.findComponent('[data-testid="board-link-element"]');

					expect(linkElement.attributes("href")).toBeUndefined();
					expect(linkElement.attributes("target")).toBeUndefined();
				});

				it("should not focus the linked card when clicked", async () => {
					const { wrapper } = setup(true);

					await wrapper.findComponent('[data-testid="board-link-element"]').trigger("click");

					expect(useElementFocusMock.focusNodeFromHash).not.toHaveBeenCalled();
				});
			});
		});
	});

	describe("onCreateUrl", () => {
		it("should request meta tags for the given url", () => {
			const { wrapper } = setupWrapper({ isEditMode: true });

			wrapper.getComponent(LinkContentElementCreate).vm.$emit("create:url", "https://abc.de/bravo-fox-delta-ohhh-mega");

			expect(useMetaTagExtractorApiMock.getMetaTags).toHaveBeenCalled();
		});

		it("should add https protocol when none is provided", () => {
			const { wrapper } = setupWrapper({ isEditMode: true });
			const url = "abc.de/my-article";

			wrapper.getComponent(LinkContentElementCreate).vm.$emit("create:url", url);

			expect(useMetaTagExtractorApiMock.getMetaTags).toHaveBeenCalledWith(`https://${url}`);
		});

		describe("when creating preview image", () => {
			const fakeMetaTags: MetaTagResult = {
				url: "https://abc.de/my-article",
				title: "my title",
				description: "",
				originalImageUrl: "https://abc.de/foto.png",
				imageUrl: "https://abc.de/foto.png",
			};

			it("should upload the external image when imageUrl is present in meta tags", async () => {
				const { wrapper, element } = setupWrapper({ isEditMode: true });
				useMetaTagExtractorApiMock.getMetaTags.mockResolvedValue(fakeMetaTags);

				await wrapper.getComponent(LinkContentElementCreate).vm.$emit("create:url", fakeMetaTags.url);
				await vi.runAllTimersAsync();

				expect(useFileStorageApiMock.uploadFromUrl).toHaveBeenCalledWith(
					fakeMetaTags.originalImageUrl,
					element.id,
					FileRecordParentType.BOARDNODES
				);
			});

			it("should set the preview image url in modelValue", async () => {
				const { wrapper, modelValueRef } = setupWrapper({ isEditMode: true });
				useMetaTagExtractorApiMock.getMetaTags.mockResolvedValue(fakeMetaTags);

				await wrapper.getComponent(LinkContentElementCreate).vm.$emit("create:url", fakeMetaTags.url);
				await vi.runAllTimersAsync();

				expect(modelValueRef.value.imageUrl).toBe("https://some.schulcloud.de/my-upload-preview-image.jpg");
			});

			it("should not set imageUrl when uploadFromUrl returns no file record", async () => {
				const { wrapper, modelValueRef } = setupWrapper({ isEditMode: true });
				useFileStorageApiMock.uploadFromUrl.mockResolvedValue(undefined);
				useMetaTagExtractorApiMock.getMetaTags.mockResolvedValue(fakeMetaTags);

				await wrapper.getComponent(LinkContentElementCreate).vm.$emit("create:url", fakeMetaTags.url);
				await vi.runAllTimersAsync();

				expect(modelValueRef.value.imageUrl).toBe("");
			});

			it("should not set imageUrl when preview is not possible", async () => {
				const { wrapper, modelValueRef } = setupWrapper({ isEditMode: true });
				vi.mocked(fileHelper.isPreviewPossible).mockReturnValue(false);
				useMetaTagExtractorApiMock.getMetaTags.mockResolvedValue(fakeMetaTags);

				await wrapper.getComponent(LinkContentElementCreate).vm.$emit("create:url", fakeMetaTags.url);
				await vi.runAllTimersAsync();

				expect(modelValueRef.value.imageUrl).toBe("");
			});
		});

		it("should sanitize html-encoded urls", () => {
			const VALID_UNSANITIZED_URL =
				"&#104;&#116;&#116;&#112;&#115;&#0000058//&#101;&#120;&#97;&#109;&#112;&#108;&#101;&#46;&#99;&#111;&#109;";
			const { wrapper } = setupWrapper({
				content: linkElementContentFactory.build({ url: VALID_UNSANITIZED_URL }),
				isEditMode: false,
			});

			expect(wrapper.html()).toEqual(expect.stringContaining("https://example.com"));
		});

		it("should sanitize javascript urls to about:blank", () => {
			const INVALID_UNSANITIZED_URL = "javascript" + ":" + "alert(document.domain)";
			const { wrapper } = setupWrapper({
				content: linkElementContentFactory.build({ url: INVALID_UNSANITIZED_URL }),
				isEditMode: false,
			});

			expect(wrapper.html()).toEqual(expect.stringContaining("about:blank"));
		});

		it("should display the hostname", () => {
			const { wrapper } = setupWrapper({
				content: linkElementContentFactory.build({ url: "https://de.wikipedia.org/dachs" }),
				isEditMode: false,
			});

			expect(wrapper.html()).toEqual(expect.stringContaining("de.wikipedia.org"));
		});
	});

	describe("autofocus prop forwarding", () => {
		describe("when useBoardFocusHandler focus callback has not been called", () => {
			it("should pass autofocus=false to LinkContentElementCreate", () => {
				const { wrapper } = setupWrapper({ isEditMode: true });

				expect(wrapper.findComponent(LinkContentElementCreate).props("autofocus")).toBe(false);
			});
		});

		describe("when useBoardFocusHandler focus callback is called", () => {
			it("should pass autofocus=true to LinkContentElementCreate", async () => {
				const { wrapper } = setupWrapper({ isEditMode: true });

				onFocusReceivedCallback?.();
				await nextTick();

				expect(wrapper.findComponent(LinkContentElementCreate).props("autofocus")).toBe(true);
			});
		});

		describe("when isEditMode transitions to false", () => {
			it("should reset autofocus so it is false when re-entering edit mode without a new focus callback", async () => {
				const { wrapper } = setupWrapper({ isEditMode: true });

				onFocusReceivedCallback?.();
				await nextTick();
				expect(wrapper.findComponent(LinkContentElementCreate).props("autofocus")).toBe(true);

				await wrapper.setProps({ isEditMode: false });
				await wrapper.setProps({ isEditMode: true });

				expect(wrapper.findComponent(LinkContentElementCreate).props("autofocus")).toBe(false);
			});
		});
	});
});
