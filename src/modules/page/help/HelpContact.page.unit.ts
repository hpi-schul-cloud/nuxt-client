import HelpContactPage from "./HelpContact.page.vue";
import { createTestAppStore, createTestEnvStore, helpIndexFactory } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { RoleName, SchulcloudTheme } from "@api-server";
import { useAppStore } from "@data-app";
import { sendHelpdeskMessage, useHelpCenterStore } from "@data-help";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

vi.mock("@/modules/data/help/help-content.loader", () => ({
	loadHelpIndex: vi.fn(async (locale: string) => helpIndexFactory({ locale })),
}));

vi.mock("@/modules/data/help/help-contact", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/modules/data/help/help-contact")>()),
	sendHelpdeskMessage: vi.fn(),
}));

vi.mock("@/router/login-redirect-url", () => ({
	getLoginUrlWithRedirect: (path: string) => `/login?redirect=${encodeURIComponent(path)}`,
}));

const setup = async (options: { query?: Record<string, string>; loggedIn?: boolean } = {}) => {
	sessionStorage.clear();
	setActivePinia(createTestingPinia({ stubActions: false }));
	createTestEnvStore({ SC_THEME: SchulcloudTheme.BRB });
	createTestAppStore({
		me: { roles: [{ id: RoleName.TEACHER, name: RoleName.TEACHER }], user: { email: "lb@schule.de" } },
	});
	useAppStore().$patch({ isLoggedIn: options.loggedIn ?? true });
	const router = createRouterMock();
	injectRouterMock(router);
	await router.push({ path: "/help/contact", query: options.query ?? {} });
	const wrapper = mount(HelpContactPage, {
		global: { plugins: [createTestingVuetify(), createTestingI18n()] },
		attachTo: document.body,
	});
	await flushPromises();
	return { wrapper, store: useHelpCenterStore() };
};

const byTestId = (id: string) => `[data-testid='${id}']`;

describe("HelpContactPage", () => {
	beforeEach(() => {
		vi.mocked(sendHelpdeskMessage).mockReset();
	});

	it("should start with the choice between a problem and an idea", async () => {
		const { wrapper } = await setup();
		expect(wrapper.find(byTestId("help-contact-title")).text()).toBe("pages.help.contact.title");
		expect(wrapper.find(byTestId("help-contact-type-problem")).exists()).toBe(true);
		expect(wrapper.find(byTestId("help-contact-type-wish")).exists()).toBe(true);
		expect(wrapper.find(byTestId("help-contact-subject")).exists()).toBe(false);
		wrapper.unmount();
	});

	it("should show the problem questions and prefill the reply address", async () => {
		const { wrapper } = await setup({ query: { type: "problem" } });
		expect(wrapper.find(byTestId("help-contact-happened")).exists()).toBe(true);
		expect(wrapper.find(byTestId("help-contact-role")).exists()).toBe(false);
		const email = wrapper.find(`${byTestId("help-contact-email")} input`).element as HTMLInputElement;
		expect(email.value).toBe("lb@schule.de");
		wrapper.unmount();
	});

	it("should prefill the role for an idea", async () => {
		const { wrapper } = await setup({ query: { type: "wish" } });
		const role = wrapper.find(`${byTestId("help-contact-role")} input`).element as HTMLInputElement;
		expect(role.value).toBe("pages.help.contact.role.lehrende");
		wrapper.unmount();
	});

	it("should name the unit read last and preselect its area", async () => {
		const { wrapper } = await setup({ query: { type: "problem", from: "raum-erstellen" } });
		expect(wrapper.find(byTestId("help-contact-context")).exists()).toBe(true);
		const checked = wrapper
			.findAll(`${byTestId("help-contact-area")} input`)
			.filter((i) => (i.element as HTMLInputElement).checked)
			.map((i) => (i.element as HTMLInputElement).value);
		expect(checked).toEqual(["Raueme"]);
		wrapper.unmount();
	});

	it("should show the unit right away and preselect a problem when coming from a unit", async () => {
		const { wrapper } = await setup({ query: { from: "raum-erstellen" } });
		expect(wrapper.find(byTestId("help-contact-context")).exists()).toBe(true);
		const problem = wrapper.find(`${byTestId("help-contact-type-problem")} input`);
		expect((problem.element as HTMLInputElement).checked).toBe(true);
		wrapper.unmount();
	});

	it("should suggest matching help while typing the subject", async () => {
		vi.useFakeTimers();
		const { wrapper } = await setup({ query: { type: "problem" } });
		await wrapper.find(`${byTestId("help-contact-subject")} input`).setValue("Raum erstellen");
		await vi.advanceTimersByTimeAsync(400);
		await flushPromises();
		vi.useRealTimers();
		expect(wrapper.findAll(byTestId("help-contact-suggestion")).length).toBeGreaterThan(0);
		wrapper.unmount();
	});

	it("should ask to log in instead of sending when logged out", async () => {
		const { wrapper } = await setup({ query: { type: "problem" }, loggedIn: false });
		expect(wrapper.find(byTestId("help-contact-login-hint")).exists()).toBe(true);
		expect(wrapper.find(byTestId("help-contact-submit")).exists()).toBe(false);
		expect(wrapper.find(byTestId("help-contact-login")).attributes("href")).toContain("/login?redirect=");
		wrapper.unmount();
	});

	it("should not send without an area", async () => {
		const { wrapper } = await setup({ query: { type: "problem" } });
		await wrapper.find(`${byTestId("help-contact-subject")} input`).setValue("Fehler");
		await wrapper.find(`${byTestId("help-contact-happened")} textarea`).setValue("Seite lädt nicht");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(sendHelpdeskMessage).not.toHaveBeenCalled();
		expect(wrapper.find(byTestId("help-contact-area-error")).exists()).toBe(true);
		wrapper.unmount();
	});

	it("should send a problem with the guided description and confirm it", async () => {
		vi.mocked(sendHelpdeskMessage).mockResolvedValue();
		const { wrapper, store } = await setup({ query: { type: "problem", from: "raum-erstellen" } });
		const trackSpy = vi.spyOn(store, "track");
		await wrapper.find(`${byTestId("help-contact-subject")} input`).setValue("Raum lässt sich nicht anlegen");
		await wrapper.find(`${byTestId("help-contact-happened")} textarea`).setValue("Fehlermeldung 500");
		await wrapper.find("form").trigger("submit");
		await flushPromises();

		expect(sendHelpdeskMessage).toHaveBeenCalledWith(
			expect.objectContaining({
				type: "problem",
				subject: "Raum lässt sich nicht anlegen",
				replyEmail: "lb@schule.de",
				problemArea: ["Raueme"],
				consent: true,
				problemDescription: expect.stringContaining("Fehlermeldung 500"),
			})
		);
		const message = vi.mocked(sendHelpdeskMessage).mock.calls[0][0];
		expect(message.type === "problem" && message.problemDescription).toContain("/help/articles/raum-erstellen");
		expect(wrapper.find(byTestId("help-contact-sent")).exists()).toBe(true);
		expect(trackSpy).toHaveBeenCalledWith(expect.objectContaining({ name: "help_contact_sent", success: true }));
		wrapper.unmount();
	});

	it("should keep the text and show an error when sending fails", async () => {
		vi.mocked(sendHelpdeskMessage).mockRejectedValue(new Error("offline"));
		const { wrapper } = await setup({ query: { type: "problem", from: "raum-erstellen" } });
		await wrapper.find(`${byTestId("help-contact-subject")} input`).setValue("Fehler");
		await wrapper.find(`${byTestId("help-contact-happened")} textarea`).setValue("Seite lädt nicht");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(wrapper.find(byTestId("help-contact-error")).text()).toBe("pages.help.contact.error");
		const subject = wrapper.find(`${byTestId("help-contact-subject")} input`).element as HTMLInputElement;
		expect(subject.value).toBe("Fehler");
		wrapper.unmount();
	});
});
