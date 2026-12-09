import BoardImportTile from "./BoardImportTile.vue";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";

describe("@feature-board-import/BoardImportTile", () => {
	let wrapper: ReturnType<typeof mount<typeof BoardImportTile>>;

	afterEach(() => {
		wrapper?.unmount();
	});

	const setup = (options?: { isDialogOpen?: boolean }) => {
		wrapper = mount(BoardImportTile, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
			},
			props: {
				isDialogOpen: options?.isDialogOpen ?? false,
				"onUpdate:isDialogOpen": (isDialogOpen: boolean) => wrapper.setProps({ isDialogOpen }),
			},
			attachTo: document.body,
		});

		return { wrapper };
	};

	it("should be a button with the title as name and the subtitle as description", () => {
		const { wrapper } = setup();

		const title = wrapper.get("[data-testid='board-import-tile-title']");
		const subtitle = wrapper.get("[data-testid='board-import-tile-subtitle']");

		expect(wrapper.element.tagName).toBe("BUTTON");
		expect(wrapper.attributes("type")).toBe("button");
		expect(title.text()).toBe("feature-board-import.title");
		expect(subtitle.text()).toBe("feature-board-import.tile.subtitle");
		expect(wrapper.attributes("aria-labelledby")).toBe(title.attributes("id"));
		expect(wrapper.attributes("aria-describedby")).toBe(subtitle.attributes("id"));
	});

	it("should open the dialog on click", async () => {
		const { wrapper } = setup();

		await wrapper.trigger("click");

		expect(wrapper.props("isDialogOpen")).toBe(true);
	});

	it("should take the focus when the dialog closes", async () => {
		const { wrapper } = setup({ isDialogOpen: true });

		await wrapper.setProps({ isDialogOpen: false });
		await nextTick();

		expect(document.activeElement).toBe(wrapper.element);
	});
});
