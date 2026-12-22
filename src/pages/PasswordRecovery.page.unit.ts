import PasswordRecoveryPage from "./PasswordRecovery.page.vue";
import { routes } from "@/router/routes";
import { mockApi, mockApiResponse } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import * as serverApi from "@api-server";
import { type PasswordRecoveryApiInterface } from "@api-server";
import { flushPromises, mount } from "@vue/test-utils";
import { type Mocked } from "vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

vi.mock("@api-server");

let recoveryApi: Mocked<PasswordRecoveryApiInterface>;

const mountPage = (token?: string) =>
	mount(PasswordRecoveryPage, {
		props: { token },
		global: {
			plugins: [createTestingVuetify(), createTestingI18n()],
			stubs: {
				DefaultWireframe: { template: "<div><slot /></div>" },
				ErrorAlert: { template: "<div><slot /></div>" },
			},
		},
	});

describe("PasswordRecoveryPage", () => {
	beforeEach(() => {
		vi.resetAllMocks();
		recoveryApi = mockApi<PasswordRecoveryApiInterface>();
		vi.mocked(serverApi.PasswordRecoveryApiFactory).mockReturnValue(recoveryApi);
		injectRouterMock(createRouterMock());
	});

	it("requests recovery and shows a generic confirmation", async () => {
		recoveryApi.passwordRecoveryControllerRequestRecovery.mockResolvedValue(mockApiResponse({ data: undefined }));
		const wrapper = mountPage();

		await wrapper.get('[data-testid="username"] input').setValue("user@example.org");
		await wrapper.get("form").trigger("submit");
		await flushPromises();

		expect(recoveryApi.passwordRecoveryControllerRequestRecovery).toHaveBeenCalledWith({
			username: "user@example.org",
		});
		expect(wrapper.text()).toContain("pages.recovery.requestConfirmation");
	});

	it("retains a fragment token after Vue Router clears the hash", async () => {
		recoveryApi.passwordRecoveryControllerValidateToken.mockResolvedValue(mockApiResponse({ data: { valid: true } }));
		const recoveryRoute = routes.find((route) => route.name === "password-recovery")!;
		const router = createRouter({
			history: createMemoryHistory(),
			routes: [{ ...recoveryRoute, component: PasswordRecoveryPage }],
		});
		await router.push("/pwrecovery#token=fragment-token");
		await router.isReady();
		const wrapper = mount(RouterView, {
			global: {
				plugins: [router, createTestingVuetify(), createTestingI18n()],
				stubs: {
					DefaultWireframe: { template: "<div><slot /></div>" },
					ErrorAlert: { template: "<div><slot /></div>" },
				},
			},
		});
		await flushPromises();
		expect(router.currentRoute.value.hash).toBe("");
		expect(recoveryApi.passwordRecoveryControllerValidateToken).toHaveBeenCalledWith({ token: "fragment-token" });
		expect(wrapper.find('[data-testid="password"] input').exists()).toBe(true);
		wrapper.unmount();
	});

	it.each(["", "   "])("rejects a blank username %j", async (username) => {
		const wrapper = mountPage();
		await wrapper.get('[data-testid="username"] input').setValue(username);
		await wrapper.get("form").trigger("submit");
		expect(recoveryApi.passwordRecoveryControllerRequestRecovery).not.toHaveBeenCalled();
		expect(wrapper.text()).toContain("common.validation.required");
	});

	it("prevents duplicate recovery submissions while pending", async () => {
		const pending =
			Promise.withResolvers<
				Awaited<ReturnType<PasswordRecoveryApiInterface["passwordRecoveryControllerRequestRecovery"]>>
			>();
		recoveryApi.passwordRecoveryControllerRequestRecovery.mockReturnValue(pending.promise);
		const wrapper = mountPage();
		await wrapper.get('[data-testid="username"] input').setValue(" User@example.org ");
		await wrapper.get("form").trigger("submit");
		await wrapper.get("form").trigger("submit");
		expect(recoveryApi.passwordRecoveryControllerRequestRecovery).toHaveBeenCalledExactlyOnceWith({
			username: "User@example.org",
		});
		pending.resolve(mockApiResponse({ data: undefined }));
		await flushPromises();
	});

	it("prevents duplicate resets while pending", async () => {
		recoveryApi.passwordRecoveryControllerValidateToken.mockResolvedValue(mockApiResponse({ data: { valid: true } }));
		const pending =
			Promise.withResolvers<
				Awaited<ReturnType<PasswordRecoveryApiInterface["passwordRecoveryControllerResetPassword"]>>
			>();
		recoveryApi.passwordRecoveryControllerResetPassword.mockReturnValue(pending.promise);
		const wrapper = mountPage("token");
		await flushPromises();
		await wrapper.get('[data-testid="password"] input').setValue("StrongPass1!");
		await wrapper.get('[data-testid="password-confirmation"] input').setValue("StrongPass1!");
		await wrapper.get("form").trigger("submit");
		await wrapper.get("form").trigger("submit");
		expect(recoveryApi.passwordRecoveryControllerResetPassword).toHaveBeenCalledTimes(1);
		pending.reject(new Error("unavailable"));
		await flushPromises();
	});

	it("retries validation using the token retained in memory", async () => {
		recoveryApi.passwordRecoveryControllerValidateToken
			.mockRejectedValueOnce(new Error("unavailable"))
			.mockResolvedValueOnce(mockApiResponse({ data: { valid: true } }));
		const wrapper = mountPage("retry-token");
		await flushPromises();
		const retry = wrapper.findAll("button").find((button) => button.text() === "common.actions.retry");
		expect(retry).toBeDefined();
		await retry!.trigger("click");
		await flushPromises();
		expect(recoveryApi.passwordRecoveryControllerValidateToken).toHaveBeenNthCalledWith(2, { token: "retry-token" });
		expect(wrapper.find('[data-testid="password"] input').exists()).toBe(true);
	});

	it("shows a generic message when requesting recovery fails", async () => {
		recoveryApi.passwordRecoveryControllerRequestRecovery.mockRejectedValue(new Error("unavailable"));
		const wrapper = mountPage();

		await wrapper.get('[data-testid="username"] input').setValue("user@example.org");
		await wrapper.get("form").trigger("submit");
		await flushPromises();

		expect(wrapper.text()).toContain("pages.recovery.genericError");
	});

	it("shows an invalid-link message for an expired token", async () => {
		recoveryApi.passwordRecoveryControllerValidateToken.mockResolvedValue(mockApiResponse({ data: { valid: false } }));
		const wrapper = mountPage("expired-token");
		await flushPromises();

		expect(recoveryApi.passwordRecoveryControllerValidateToken).toHaveBeenCalledWith({ token: "expired-token" });
		expect(wrapper.text()).toContain("pages.recovery.invalidLink");
	});

	it("ignores a pending validation when navigation replaces the token with a malformed one", async () => {
		const pending =
			Promise.withResolvers<
				Awaited<ReturnType<PasswordRecoveryApiInterface["passwordRecoveryControllerValidateToken"]>>
			>();
		recoveryApi.passwordRecoveryControllerValidateToken.mockReturnValueOnce(pending.promise);
		const wrapper = mountPage("old-token");
		await flushPromises();
		expect(wrapper.text()).toContain("pages.recovery.checking");
		await wrapper.setProps({ token: "invalid.token" });
		pending.resolve(mockApiResponse({ data: { valid: true } }));
		await flushPromises();

		expect(wrapper.text()).toContain("pages.recovery.invalidLink");
		expect(recoveryApi.passwordRecoveryControllerValidateToken).toHaveBeenCalledTimes(1);
	});

	it("shows a generic message when token validation fails", async () => {
		recoveryApi.passwordRecoveryControllerValidateToken.mockRejectedValue(new Error("unavailable"));
		const wrapper = mountPage("token");
		await flushPromises();

		expect(wrapper.text()).toContain("pages.recovery.genericError");
	});

	it("shows password validation and mismatch errors without submitting", async () => {
		recoveryApi.passwordRecoveryControllerValidateToken.mockResolvedValue(mockApiResponse({ data: { valid: true } }));
		const wrapper = mountPage("valid-token");
		await flushPromises();

		await wrapper.get('[data-testid="password"] input').setValue("weak");
		await wrapper.get('[data-testid="password-confirmation"] input').setValue("different");
		await wrapper.get("form").trigger("submit");
		await flushPromises();
		expect(wrapper.text()).toContain("pages.recovery.credentialRequirements");
		expect(recoveryApi.passwordRecoveryControllerResetPassword).not.toHaveBeenCalled();

		await wrapper.get('[data-testid="password"] input').setValue("StrongPass1!");
		await wrapper.get('[data-testid="password-confirmation"] input').setValue("DifferentPass1!");
		await wrapper.get("form").trigger("submit");
		await flushPromises();
		expect(wrapper.text()).toContain("pages.recovery.credentialsDoNotMatch");
		expect(recoveryApi.passwordRecoveryControllerResetPassword).not.toHaveBeenCalled();
	});

	it("shows a generic invalid-link message when reset rejects a valid token", async () => {
		recoveryApi.passwordRecoveryControllerValidateToken.mockResolvedValue(mockApiResponse({ data: { valid: true } }));
		recoveryApi.passwordRecoveryControllerResetPassword.mockRejectedValue({
			isAxiosError: true,
			response: { status: 400 },
		});
		const wrapper = mountPage("used-token");
		await flushPromises();

		await wrapper.get('[data-testid="password"] input').setValue("StrongPass1!");
		await wrapper.get('[data-testid="password-confirmation"] input').setValue("StrongPass1!");
		await wrapper.get("form").trigger("submit");
		await flushPromises();

		expect(recoveryApi.passwordRecoveryControllerResetPassword).toHaveBeenCalledWith({
			token: "used-token",
			password: "StrongPass1!",
		});
		expect(wrapper.text()).toContain("pages.recovery.invalidLink");
	});
});
