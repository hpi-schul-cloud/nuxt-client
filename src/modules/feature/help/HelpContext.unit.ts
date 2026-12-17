import HelpContext from "./HelpContext.vue";
import { createTestAppStoreWithRole, createTestEnvStore, helpIndexFactory } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { RoleName, SchulcloudTheme } from "@api-server";
import { useHelpCenterStore } from "@data-help";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

vi.mock("@/modules/data/help/help-content.loader", () => ({
	loadHelpIndex: vi.fn(async () => helpIndexFactory()),
}));

// The prototype branch switches context help on by default (PROTOTYPE_FLAGS); here only the server flag counts.
vi.mock("@/modules/data/help/help-flags", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/modules/data/help/help-flags")>();
	const { computed } = await import("vue");
	const { useEnvStore } = await import("@data-env");
	return {
		...actual,
		useHelpFlags: () => {
			const env = computed(() => useEnvStore().env as unknown as Record<string, unknown>);
			return {
				isContextHelpEnabled: computed(() => actual.isHelpFlagOn("context", env.value, [])),
				isTourEnabled: computed(() => actual.isHelpFlagOn("tour", env.value, [])),
			};
		},
	};
});

describe("HelpContext", () => {
	const setup = async (id: string, contextEnabled = true) => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		createTestEnvStore({
			SC_THEME: SchulcloudTheme.BRB,
			...({ FEATURE_HELP_CONTEXT_ENABLED: contextEnabled } as Record<string, boolean>),
		});
		createTestAppStoreWithRole(RoleName.TEACHER);
		injectRouterMock(createRouterMock());
		const wrapper = mount(HelpContext, {
			attachTo: document.body,
			props: { id, label: "Räume" },
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
		});
		await flushPromises();
		return { wrapper, store: useHelpCenterStore() };
	};

	afterEach(() => {
		document.body.innerHTML = "";
	});

	it("should show nothing while the context help is switched off", async () => {
		const { wrapper } = await setup("rooms.was-ist", false);
		expect(wrapper.find("[data-testid='help-context']").exists()).toBe(false);
		wrapper.unmount();
	});

	it("should show nothing for a target that does not apply here", async () => {
		const { wrapper } = await setup("thr.only");
		expect(wrapper.find("[data-testid='help-context']").exists()).toBe(false);
		wrapper.unmount();
	});

	it("should show a short text in a small window", async () => {
		const { wrapper, store } = await setup("rooms.was-ist");
		await wrapper.find("[data-testid='help-context-rooms.was-ist']").trigger("click");
		await flushPromises();
		const text = document.body.querySelector("[data-testid='help-context-dialog-text']");
		expect(text?.textContent).toContain("Ein Raum ist ein flexibles Arbeitsumfeld.");
		expect(store.panel.open).toBe(false);
		wrapper.unmount();
	});

	it("should open a whole unit in the side panel", async () => {
		const { wrapper, store } = await setup("rooms.erstellen");
		await wrapper.find("[data-testid='help-context-rooms.erstellen']").trigger("click");
		await flushPromises();
		expect(store.panel).toMatchObject({ open: true, unitId: "raum-erstellen" });
		expect(store.track).toHaveBeenCalledWith({
			name: "help_context_open",
			context: "rooms.erstellen",
			form: "seitenleiste",
		});
		wrapper.unmount();
	});

	it("should name what it explains for screen readers", async () => {
		const { wrapper } = await setup("rooms.was-ist");
		expect(wrapper.find("[data-testid='help-context-rooms.was-ist']").attributes("aria-label")).toBe(
			"feature.help.context.aria"
		);
		wrapper.unmount();
	});
});
