import BoardImportSourcePreview from "./BoardImportSourcePreview.vue";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { mount } from "@vue/test-utils";
import { VProgressCircular } from "vuetify/components";

describe("@feature-board-import/BoardImportSourcePreview", () => {
	const setup = (props: Partial<InstanceType<typeof BoardImportSourcePreview>["$props"]> = {}) => {
		const wrapper = mount(BoardImportSourcePreview, {
			global: {
				plugins: [
					createTestingVuetify(),
					createTestingI18n({
						messages: {
							en: {
								"feature-board-import.dialog.check.checking": "Checking",
								"feature-board-import.dialog.check.notChecked": "Not checked",
								"feature-board-import.dialog.check.sections": "no section | 1 section | {count} sections",
								"feature-board-import.dialog.check.cards": "no card | 1 card | {count} cards",
							},
						},
					}),
				],
			},
			props: { isChecking: false, isNotChecked: false, ...props },
		});

		return { wrapper };
	};

	describe("when the check runs", () => {
		it("should show the text and a progress indicator", () => {
			const { wrapper } = setup({ isChecking: true });

			expect(wrapper.text()).toContain("Checking");
			expect(wrapper.findComponent(VProgressCircular).exists()).toBe(true);
		});
	});

	describe("when a board is given", () => {
		it("should show the title and the counts", () => {
			const board = { title: "My board", sectionCount: 2, cardCount: 1 };
			const { wrapper } = setup({ board });

			expect(wrapper.find("[data-testid='board-import-preview-title']").text()).toBe(board.title);
			expect(wrapper.find("[data-testid='board-import-preview-title']").attributes("title")).toBe(board.title);
			expect(wrapper.find("[data-testid='board-import-preview-counts']").text()).toContain("2 sections");
			expect(wrapper.find("[data-testid='board-import-preview-counts']").text()).toContain("1 card");
		});

		it("should show only the numbers for an empty title", () => {
			const { wrapper } = setup({ board: { title: "", sectionCount: 2, cardCount: 1 } });

			expect(wrapper.find("[data-testid='board-import-preview-title']").exists()).toBe(false);
			expect(wrapper.find("[data-testid='board-import-preview-counts']").exists()).toBe(true);
		});
	});

	describe("when the board was not checked", () => {
		it("should show the note", () => {
			const { wrapper } = setup({ isNotChecked: true });

			expect(wrapper.text()).toContain("Not checked");
		});
	});

	describe("when nothing is given", () => {
		it("should show nothing and keep the live region", () => {
			const { wrapper } = setup();

			expect(wrapper.text()).toBe("");
			expect(wrapper.attributes("aria-live")).toBe("polite");
		});
	});
});
