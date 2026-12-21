import PasswordRecoveryPage from "./PasswordRecovery.page.vue";
import { mockApi, mockApiResponse } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import * as serverApi from "@api-server";
import { type PasswordRecoveryApiInterface } from "@api-server";
import { flushPromises, mount } from "@vue/test-utils";
import { type Mocked } from "vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

	it("shows a generic message when requesting recovery fails", async () => {
		recoveryApi.passwordRecoveryControllerRequestRecovery.mockRejectedValue(new Error("unavailable"));
		const wrapper = mountPage();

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
