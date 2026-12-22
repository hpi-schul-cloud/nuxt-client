import HelpContactPage from "./HelpContact.page.vue";
import HelpContactForm from "./HelpContactForm.vue";
import { initializeAxios } from "@/utils/api";
import { createTestAppStore, createTestEnvStore, expectNotification, mockAxiosInstance } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount, VueWrapper } from "@vue/test-utils";
import { AxiosInstance } from "axios";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";
import { nextTick } from "vue";
import { createRouterMock, injectRouterMock } from "vue-router-mock";
import { VSelect } from "vuetify/components";

describe("HelpContactPage", () => {
	let axiosMock: Mocked<AxiosInstance>;

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		axiosMock = mockAxiosInstance();
		initializeAxios(axiosMock);
		injectRouterMock(createRouterMock());
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	const setup = () => {
		createTestAppStore({ me: { user: { email: "teacher@example.com" } } });
		createTestEnvStore({ SC_TITLE: "dBildungscloud" });

		const wrapper = mount(HelpContactPage, {
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
			attachTo: document.body,
		});

		return { wrapper };
	};

	const fillCommonFields = async (wrapper: VueWrapper) => {
		wrapper.findComponent(VSelect).setValue(["Kurse", "Aufgaben"]);
		await nextTick();
	};

	const fillProblemForm = async (wrapper: VueWrapper) => {
		await fillCommonFields(wrapper);
		await wrapper.find('[data-testid="bug_headline"]').setValue("Cannot open course");
		await wrapper.find('[data-testid="bug_description"]').setValue("The course page stays empty.");
		await wrapper.find('[data-testid="bug_device"]').setValue("iPhone X");
	};

	const submit = async (wrapper: VueWrapper, testId: string) => {
		await wrapper.find(`[data-testid="${testId}"]`).trigger("submit");
		await flushPromises();
	};

	const getSentFormData = () => axiosMock.post.mock.calls[0][1] as FormData;

	it("should show the problem form by default with the user's email prefilled", () => {
		const { wrapper } = setup();

		expect(wrapper.findComponent(HelpContactForm).props("type")).toBe("problem");
		expect((wrapper.find('[data-testid="bug_email"]').element as HTMLInputElement).value).toBe("teacher@example.com");
		expect(wrapper.find("#bug_submit").exists()).toBe(true);
	});

	it("should switch to the wish form", async () => {
		const { wrapper } = setup();

		await wrapper.find("#wish").trigger("click");

		expect(wrapper.findComponent(HelpContactForm).props("type")).toBe("wish");
		expect(wrapper.find("#wishTitle").exists()).toBe(true);
		expect(wrapper.find("#wish_submit").exists()).toBe(true);
	});

	it("should send a problem as multipart form data and notify the success", async () => {
		axiosMock.post.mockResolvedValue({ data: {} });
		const { wrapper } = setup();
		await fillProblemForm(wrapper);

		await submit(wrapper, "help-contact-form-problem");

		expect(axiosMock.post).toHaveBeenCalledWith("/v3/helpdesk/problem", expect.any(FormData));
		const formData = getSentFormData();
		expect(formData.get("supportType")).toBe("problem");
		expect(formData.get("subject")).toBe("Cannot open course");
		expect(formData.get("problemDescription")).toBe("The course page stays empty.");
		expect(formData.get("device")).toBe("iPhone X");
		expect(formData.get("replyEmail")).toBe("teacher@example.com");
		expect(formData.getAll("problemArea[]")).toEqual(["Kurse", "Aufgaben"]);
		expect(formData.get("consent")).toBe("true");
		expectNotification("success");
	});

	it("should send a wish to the wish endpoint", async () => {
		axiosMock.post.mockResolvedValue({ data: {} });
		const { wrapper } = setup();
		await wrapper.find("#wish").trigger("click");
		await fillCommonFields(wrapper);
		await wrapper.find("#wishTitle").setValue("Sort tasks");
		await wrapper.find('input[name="role"]').setValue("Lernbegleitende");
		await wrapper.find('textarea[name="desire"]').setValue("sort tasks by date");
		await wrapper.find('textarea[name="benefit"]').setValue("find them faster");

		await submit(wrapper, "help-contact-form-wish");

		expect(axiosMock.post).toHaveBeenCalledWith("/v3/helpdesk/wish", expect.any(FormData));
		const formData = getSentFormData();
		expect(formData.get("supportType")).toBe("wish");
		expect(formData.get("role")).toBe("Lernbegleitende");
		expect(formData.get("desire")).toBe("sort tasks by date");
		expect(formData.get("benefit")).toBe("find them faster");
		expect(formData.has("acceptanceCriteria")).toBe(false);
	});

	it("should not send the consent when it is unchecked", async () => {
		axiosMock.post.mockResolvedValue({ data: {} });
		const { wrapper } = setup();
		await fillProblemForm(wrapper);
		await wrapper.find('[data-testid="problem-consent"] input').setValue(false);

		await submit(wrapper, "help-contact-form-problem");

		expect(getSentFormData().has("consent")).toBe(false);
	});

	it("should not send an incomplete form", async () => {
		const { wrapper } = setup();

		await submit(wrapper, "help-contact-form-problem");

		expect(axiosMock.post).not.toHaveBeenCalled();
	});

	it("should notify an error when sending fails", async () => {
		axiosMock.post.mockRejectedValue(new Error("error"));
		const { wrapper } = setup();
		await fillProblemForm(wrapper);

		await submit(wrapper, "help-contact-form-problem");

		expectNotification("error");
	});

	it("should show the thank you text with the instance title", () => {
		const { wrapper } = setup();

		expect(wrapper.find("#feedback_header").text()).toContain("pages.help.contact.thankYou");
	});
});
