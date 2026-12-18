import { BoardImportSource } from "./board-import-source";
import BoardImportHelp from "./BoardImportHelp.vue";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { mount } from "@vue/test-utils";

describe("@feature-board-import/BoardImportHelp", () => {
	const setup = (source: BoardImportSource, isOpen = false) => {
		const wrapper = mount(BoardImportHelp, {
			global: {
				plugins: [
					createTestingVuetify(),
					createTestingI18n({
						messages: {
							en: {
								"feature-board-import.dialog.help.shareTitle": "share {source}",
								"feature-board-import.dialog.help.exportTitle": "export {source}",
							},
						},
					}),
				],
			},
			props: { source, isOpen },
		});
		const toggle = wrapper.find("[data-testid='board-import-help-toggle']");

		return { wrapper, toggle };
	};

	it("should name a link source in the title", () => {
		const { toggle } = setup(BoardImportSource.TASKCARDS);

		expect(toggle.text()).toBe("share TaskCards");
	});

	it("should name a file source in the title", () => {
		const { toggle } = setup(BoardImportSource.EDUMAPS);

		expect(toggle.text()).toBe("export Edumaps");
	});

	it("should show the steps of the source", () => {
		const { wrapper } = setup(BoardImportSource.TASKCARDS, true);

		const steps = wrapper.findAll("[data-testid='board-import-help'] li").map((step) => step.text());

		expect(steps).toEqual([1, 2, 3, 4].map((step) => `feature-board-import.dialog.help.taskcards.step${step}`));
	});

	it("should tell assistive technology if the help is open", () => {
		const closed = setup(BoardImportSource.TASKCARDS);
		const open = setup(BoardImportSource.TASKCARDS, true);

		expect(closed.toggle.attributes("aria-expanded")).toBe("false");
		expect(open.toggle.attributes("aria-expanded")).toBe("true");
	});

	it("should ask to open and to close when the user clicks the title", async () => {
		const { wrapper, toggle } = setup(BoardImportSource.TASKCARDS);

		await toggle.trigger("click");
		await wrapper.setProps({ isOpen: true });
		await toggle.trigger("click");

		expect(wrapper.emitted("update:isOpen")).toEqual([[true], [false]]);
	});
});
