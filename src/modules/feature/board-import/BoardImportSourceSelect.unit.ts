import { BoardImportSource } from "./board-import-source";
import BoardImportSourceSelect from "./BoardImportSourceSelect.vue";
import { createTestingI18n } from "@@/tests/test-utils/setup";
import { mount } from "@vue/test-utils";

describe("@feature-board-import/BoardImportSourceSelect", () => {
	const setup = (errorMessages: string[] = []) => {
		const sources = [BoardImportSource.TASKCARDS, BoardImportSource.PADLET];
		const wrapper = mount(BoardImportSourceSelect, {
			attachTo: document.body,
			global: { plugins: [createTestingI18n()] },
			props: { modelValue: BoardImportSource.TASKCARDS, sources, errorMessages },
		});
		const getInput = (source: BoardImportSource) => wrapper.find(`[data-testid='board-import-source-${source}'] input`);

		return { wrapper, sources, getInput };
	};

	it("should show one option for each source and select the given source", () => {
		const { wrapper, sources } = setup();

		const inputs = wrapper.findAll<HTMLInputElement>("input");

		expect(inputs.map((input) => input.element.value)).toEqual(sources);
		expect(inputs.map((input) => input.element.checked)).toEqual([true, false]);
		expect(wrapper.findAll("label").map((label) => label.text())).toEqual(["TaskCards", "Padlet"]);
	});

	it("should give the source that the user selects", async () => {
		const { wrapper, getInput } = setup();

		await getInput(BoardImportSource.PADLET).setValue(true);

		expect(wrapper.emitted("update:modelValue")).toEqual([[BoardImportSource.PADLET]]);
	});

	it("should show the errors and connect them to the group", () => {
		const { wrapper } = setup(["first error", "second error"]);

		const error = wrapper.find("[data-testid='board-import-source-error']");

		expect(error.text()).toBe("first errorsecond error");
		expect(wrapper.find("fieldset").attributes("aria-describedby")).toBe(error.attributes("id"));
	});

	it("should move the focus to the selected source", async () => {
		const { wrapper, getInput } = setup();

		await wrapper.vm.focusSelected();

		expect(document.activeElement).toBe(getInput(BoardImportSource.TASKCARDS).element);
		wrapper.unmount();
	});
});
