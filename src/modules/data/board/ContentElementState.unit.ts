import { useCardStore } from "./Card.store";
import { useContentElementState } from "./ContentElementState.composable";
import { mountComposable } from "@@/tests/test-utils/mountComposable";
import { ContentElementType, RichTextElementResponse } from "@api-server";
import { createTestingPinia } from "@pinia/testing";
import { setActivePinia } from "pinia";
import { nextTick, reactive } from "vue";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

vi.mock("@util-board/InlineEditInteractionHandler.composable");

const TEST_ELEMENT: RichTextElementResponse = {
	id: "test-id",
	type: ContentElementType.RICH_TEXT,
	content: {
		text: "TestContent",
		inputFormat: "richTextCk5",
	},
	timestamps: {
		lastUpdatedAt: new Date().toString(),
		createdAt: new Date().toString(),
	},
};

vi.mock("vue-i18n", () => ({
	useI18n: vi.fn().mockReturnValue({ t: (key: string) => key }),
}));

describe("useContentElementState composable", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		setActivePinia(createTestingPinia());
		injectRouterMock(createRouterMock());
	});
	afterEach(() => {
		vi.useRealTimers();
	});
	const setup = (options = { isEditMode: false, element: TEST_ELEMENT }) =>
		mountComposable(() => useContentElementState(options));

	it("should unwrap element model data", () => {
		const { modelValue } = setup();
		expect(modelValue.value).toStrictEqual(TEST_ELEMENT.content);
	});

	it("updates read-only content when a polling snapshot replaces the element", async () => {
		const props = reactive({ isEditMode: false, element: structuredClone(TEST_ELEMENT) });
		const { modelValue } = setup(props);
		props.element = { ...props.element, content: { ...props.element.content, text: "Preview ready" } };
		await nextTick();
		expect(modelValue.value.text).toBe("Preview ready");
	});

	it("updates read-only content when a socket update mutates the element", async () => {
		const props = reactive({ isEditMode: false, element: structuredClone(TEST_ELEMENT) });
		const { modelValue } = setup(props);
		props.element.content.text = "Socket update";
		await nextTick();
		expect(modelValue.value.text).toBe("Socket update");
	});

	it("preserves local edits when a server snapshot replaces the element", async () => {
		const props = reactive({ isEditMode: true, element: structuredClone(TEST_ELEMENT) });
		const { modelValue } = setup(props);
		props.element = { ...props.element, content: { ...props.element.content, text: "Remote update" } };
		await nextTick();
		expect(modelValue.value.text).toBe(TEST_ELEMENT.content.text);
	});

	it("saves nested edits after server content replacement without saving the snapshot", async () => {
		const props = reactive({ isEditMode: false, element: structuredClone(TEST_ELEMENT) });
		const { modelValue } = setup(props);
		const store = useCardStore();
		props.element = { ...props.element, content: { ...props.element.content, text: "Preview ready" } };
		await nextTick();
		await vi.advanceTimersByTimeAsync(500);
		expect(store.updateElementRequest).not.toHaveBeenCalled();

		props.isEditMode = true;
		modelValue.value.text = "My caption";
		await nextTick();
		await vi.advanceTimersByTimeAsync(500);
		expect(store.updateElementRequest).toHaveBeenCalledExactlyOnceWith({
			element: { ...props.element, content: { ...props.element.content, text: "My caption" } },
		});
	});

	it("does not save incoming socket mutations", async () => {
		const props = reactive({ isEditMode: false, element: structuredClone(TEST_ELEMENT) });
		const { modelValue } = setup(props);
		props.element.content.text = "Socket preview";
		await nextTick();
		await vi.advanceTimersByTimeAsync(500);
		expect(modelValue.value.text).toBe("Socket preview");
		expect(useCardStore().updateElementRequest).not.toHaveBeenCalled();
	});

	it("debounces local content replacement", async () => {
		const props = reactive({ isEditMode: true, element: structuredClone(TEST_ELEMENT) });
		const { modelValue } = setup(props);
		modelValue.value = { ...modelValue.value, text: "First edit" };
		await nextTick();
		await vi.advanceTimersByTimeAsync(100);
		expect(useCardStore().updateElementRequest).not.toHaveBeenCalled();
		modelValue.value.text = "Latest edit";
		await nextTick();
		await vi.advanceTimersByTimeAsync(500);
		expect(useCardStore().updateElementRequest).toHaveBeenCalledTimes(1);
		expect(useCardStore().updateElementRequest).toHaveBeenCalledWith({
			element: { ...props.element, content: modelValue.value },
		});
	});
});
