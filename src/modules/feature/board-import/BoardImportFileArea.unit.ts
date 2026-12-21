import BoardImportFileArea from "./BoardImportFileArea.vue";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { flushPromises, mount } from "@vue/test-utils";

describe("@feature-board-import/BoardImportFileArea", () => {
	let wrapper: ReturnType<typeof mount<typeof BoardImportFileArea>>;

	afterEach(() => {
		wrapper?.unmount();
	});

	const setup = (options?: { modelValue?: File; errorMessages?: string[] }) => {
		const file = new File(["{}"], "board.json", { type: "application/json" });
		Object.defineProperty(file, "size", { value: 1536 });
		const accept = ".json,application/json";
		const hint = "JSON file";

		wrapper = mount(BoardImportFileArea, {
			global: {
				plugins: [
					createTestingVuetify(),
					createTestingI18n({
						messages: { en: { "feature-board-import.dialog.fileArea.removeFile": "remove {name}" } },
					}),
				],
			},
			props: {
				accept,
				hint,
				errorMessages: options?.errorMessages,
				modelValue: options?.modelValue ?? null,
				"onUpdate:modelValue": (modelValue: File | null) => wrapper.setProps({ modelValue }),
			},
			attachTo: document.body,
		});

		const input = wrapper.find<HTMLInputElement>("input[type='file']");
		const selectWithInput = async () => {
			Object.defineProperty(input.element, "files", { value: [file], configurable: true });
			await input.trigger("change");
			await flushPromises();
		};

		return { wrapper, file, accept, hint, input, selectWithInput };
	};

	describe("when no file is selected", () => {
		it("should show the drop zone with the hint and the select button", () => {
			const { wrapper, hint, accept, input } = setup();

			expect(wrapper.find("[data-testid='board-import-file-drop-zone']").text()).toContain(hint);
			expect(wrapper.find("[data-testid='board-import-file-select']").exists()).toBe(true);
			expect(wrapper.find("[data-testid='board-import-file-selected']").exists()).toBe(false);
			expect(input.attributes("accept")).toBe(accept);
		});

		it("should open the file selection of the browser with the select button", async () => {
			const { wrapper, input } = setup();
			const clickSpy = vi.spyOn(input.element, "click");

			await wrapper.find("[data-testid='board-import-file-select']").trigger("click");

			expect(clickSpy).toHaveBeenCalled();
		});

		it("should select the file from the file selection of the browser", async () => {
			const { wrapper, file, selectWithInput } = setup();

			await selectWithInput();

			expect(wrapper.emitted("update:modelValue")).toEqual([[file]]);
		});

		it("should select a dropped file", async () => {
			const { wrapper, file } = setup();

			await wrapper
				.find("[data-testid='board-import-file-drop-zone']")
				.trigger("drop", { dataTransfer: { files: [file] } });

			expect(wrapper.emitted("update:modelValue")).toEqual([[file]]);
		});

		it("should select no file when the drop has no file", async () => {
			const { wrapper } = setup();

			await wrapper
				.find("[data-testid='board-import-file-drop-zone']")
				.trigger("drop", { dataTransfer: { files: [] } });

			expect(wrapper.emitted("update:modelValue")).toBeUndefined();
		});

		it("should mark the drop zone while a file is dragged over it", async () => {
			const { wrapper } = setup();
			const dropZone = wrapper.find("[data-testid='board-import-file-drop-zone']");

			await dropZone.trigger("dragenter");

			expect(dropZone.classes()).toContain("drop-zone--active");

			await dropZone.trigger("dragleave", { relatedTarget: document.body });

			expect(dropZone.classes()).not.toContain("drop-zone--active");
		});

		it("should keep the mark while the file moves over a child of the drop zone", async () => {
			const { wrapper } = setup();
			const dropZone = wrapper.find("[data-testid='board-import-file-drop-zone']");
			const child = wrapper.find("[data-testid='board-import-file-select']").element;

			await dropZone.trigger("dragenter");
			await dropZone.trigger("dragleave", { relatedTarget: child });

			expect(dropZone.classes()).toContain("drop-zone--active");
		});

		it("should move the focus to the remove button after a file was selected", async () => {
			const { wrapper, selectWithInput } = setup();

			await selectWithInput();

			expect(document.activeElement).toBe(wrapper.find("[data-testid='board-import-file-remove']").element);
		});
	});

	describe("when a file is selected", () => {
		const setupSelected = () => {
			const file = new File(["{}"], "selected.json");
			Object.defineProperty(file, "size", { value: 1536 });

			return { ...setup({ modelValue: file }), file };
		};

		it("should show the name and the size of the file in place of the drop zone", () => {
			const { wrapper, file } = setupSelected();

			expect(wrapper.find("[data-testid='board-import-file-name']").text()).toBe(file.name);
			expect(wrapper.find("[data-testid='board-import-file-size']").text()).toBe("1.5 KB");
			expect(wrapper.find("[data-testid='board-import-file-drop-zone']").exists()).toBe(false);
		});

		it("should name the file in the label of the remove button", () => {
			const { wrapper, file } = setupSelected();

			const removeButton = wrapper.find("[data-testid='board-import-file-remove']");

			expect(removeButton.attributes("aria-label")).toBe(`remove ${file.name}`);
		});

		it("should remove the file and move the focus to the select button", async () => {
			const { wrapper } = setupSelected();

			await wrapper.find("[data-testid='board-import-file-remove']").trigger("click");
			await flushPromises();

			expect(wrapper.emitted("update:modelValue")).toEqual([[null]]);
			expect(document.activeElement).toBe(wrapper.find("[data-testid='board-import-file-select']").element);
		});
	});

	describe("when there are error messages", () => {
		it("should show them as an alert", () => {
			const errorMessages = ["The file is too large."];
			const { wrapper } = setup({ errorMessages });

			const alert = wrapper.find("[role='alert']");

			expect(alert.text()).toBe(errorMessages[0]);
		});
	});
});
