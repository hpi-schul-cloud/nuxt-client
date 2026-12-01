import VideoConferenceContentElementCreate from "./VideoConferenceContentElementCreate.vue";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { BOARD_IS_LIST_LAYOUT } from "@util-board";
import { mount } from "@vue/test-utils";

const setupWrapper = ({
	propsData = {},
}: {
	propsData?: object;
} = {}) => {
	const onCreateTitle = vi.fn();
	const onValidationFailed = vi.fn();

	const wrapper = mount(VideoConferenceContentElementCreate, {
		global: {
			plugins: [createTestingVuetify(), createTestingI18n()],
			provide: {
				[BOARD_IS_LIST_LAYOUT as symbol]: false,
			},
		},
		props: {
			isDetailView: false,
			"onCreate:title": onCreateTitle,
			"onValidation:failed": onValidationFailed,
			...propsData,
		},
	});
	return { wrapper, onCreateTitle, onValidationFailed };
};

const title = "video conference title";

describe("VideoConferenceContentElementCreate", () => {
	afterEach(() => {
		vi.resetAllMocks();
	});

	// wrapper.emitted() is cleared on unmount, so events emitted during unmount are asserted via listener spies
	describe("when component is unmounted", () => {
		it("should emit create:title event with valid title", async () => {
			const { wrapper, onCreateTitle } = setupWrapper();
			await wrapper.findComponent({ name: "VTextField" }).setValue(title);

			wrapper.unmount();

			expect(onCreateTitle).toHaveBeenCalledTimes(1);
			expect(onCreateTitle).toHaveBeenCalledWith(title);
		});

		it("should not emit create:title event when title is empty", async () => {
			const { wrapper, onCreateTitle } = setupWrapper();
			await wrapper.findComponent({ name: "VTextField" }).setValue("");

			wrapper.unmount();

			expect(onCreateTitle).not.toHaveBeenCalled();
		});

		it("should not emit create:title event when title is unchanged", async () => {
			const existingTitle = "Existing Title";
			const { wrapper, onCreateTitle } = setupWrapper({ propsData: { existingTitle } });

			wrapper.unmount();

			expect(onCreateTitle).not.toHaveBeenCalled();
		});

		it("should emit create:title event when title is changed from existing title", async () => {
			const existingTitle = "Existing Title";
			const newTitle = "New Title";
			const { wrapper, onCreateTitle } = setupWrapper({ propsData: { existingTitle } });

			await wrapper.findComponent({ name: "VTextField" }).setValue(newTitle);

			wrapper.unmount();

			expect(onCreateTitle).toHaveBeenCalledTimes(1);
			expect(onCreateTitle).toHaveBeenCalledWith(newTitle);
		});

		it("should emit validation:failed when title contains an opening tag string without empty space", async () => {
			const existingTitle = "Existing Title";
			const invalidTitle = "<invalid";
			const { wrapper, onCreateTitle, onValidationFailed } = setupWrapper({ propsData: { existingTitle } });

			await wrapper.findComponent({ name: "VTextField" }).setValue(invalidTitle);

			wrapper.unmount();

			expect(onCreateTitle).not.toHaveBeenCalled();
			expect(onValidationFailed).toHaveBeenCalledTimes(1);
			expect(onValidationFailed).toHaveBeenCalledWith("common.validation.containsOpeningTag.discardChanges");
		});
	});

	describe("validation", () => {
		it("should show opening-tag error when title contains an opening tag without empty space", async () => {
			const { wrapper } = setupWrapper();
			const textField = wrapper.findComponent({ name: "VTextField" });

			await textField.setValue("<invalid");
			await textField.trigger("blur");

			const alerts = wrapper.find('[role="alert"]');
			expect(alerts.text()).toEqual("common.validation.containsOpeningTag");
		});

		it("should not show error-message when title is valid", async () => {
			const { wrapper } = setupWrapper();
			await wrapper.findComponent({ name: "VTextField" }).setValue(title);

			const alerts = wrapper.find('[role="alert"]');
			expect(alerts.text()).toBe("");
		});
	});

	describe("when detail view is enabled", () => {
		it("should have list style", () => {
			const { wrapper } = setupWrapper({
				propsData: {
					isDetailView: true,
				},
			});

			const element = wrapper.findComponent("[data-testid='board-video-conference-element-create']");
			expect(element.exists()).toBe(true);
			expect(element.classes()).toContain("flex-row");
		});
	});
});
