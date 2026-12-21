import { useAccount } from "./account.composable";
import { initializeAxios } from "@/utils/api";
import { createTestAppStore, mockAxiosInstance } from "@@/tests/test-utils";
import * as serverApi from "@api-server";
import { useAppStore } from "@data-app";
import { createTestingPinia } from "@pinia/testing";
import { setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

describe("useAccount", () => {
	const mockAccountApi = {
		accountControllerUpdateMyAccount: vi.fn(),
	};
	const mockOauth2Api = {
		oauthProviderControllerListConsentSessions: vi.fn(),
		oauthProviderControllerRevokeConsentSession: vi.fn(),
	};

	const setupStore = (user: Partial<serverApi.MeUserResponse> = {}) => {
		const { mockedMe } = createTestAppStore({
			me: { user: { firstName: "Max", lastName: "Mustermann", email: "max@example.com", ...user } },
		});
		useAppStore().login = vi.fn().mockResolvedValue({});
		useAppStore().updateUserVisibility = vi.fn().mockResolvedValue(true);

		return { userId: mockedMe.user.id };
	};

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		initializeAxios(mockAxiosInstance());
		vi.clearAllMocks();

		vi.spyOn(serverApi, "AccountApiFactory").mockReturnValue(
			mockAccountApi as unknown as serverApi.AccountApiInterface
		);
		vi.spyOn(serverApi, "Oauth2ApiFactory").mockReturnValue(mockOauth2Api as unknown as serverApi.Oauth2ApiInterface);
	});

	it("loads the user profile from the /me data in the app store", async () => {
		const { userId } = setupStore({ discoverable: true });

		const { loadProfile, profile } = useAccount();
		const result = await loadProfile();

		expect(result).toEqual(
			expect.objectContaining({
				id: userId,
				firstName: "Max",
				lastName: "Mustermann",
				email: "max@example.com",
				discoverable: true,
			})
		);
		expect(profile.value).toBe(result);
	});

	it("updates profile via PATCH /account/me and reloads the profile from /me", async () => {
		setupStore();
		mockAccountApi.accountControllerUpdateMyAccount.mockResolvedValueOnce({});
		vi.mocked(useAppStore().login).mockImplementationOnce(async () => {
			useAppStore().meResponse!.user.email = "new@example.com";
		});

		const { updateProfile, profile } = useAccount();
		const result = await updateProfile({
			passwordOld: "currentPassword",
			email: "new@example.com",
		});

		expect(result).toEqual({ success: true });
		expect(useAppStore().login).toHaveBeenCalled();
		expect(mockAccountApi.accountControllerUpdateMyAccount).toHaveBeenCalledWith({
			passwordOld: "currentPassword",
			email: "new@example.com",
		});
		expect(profile.value?.email).toBe("new@example.com");
	});

	it("updates visibility in central directory via the app store", async () => {
		setupStore();
		const { loadProfile, updateVisibility, profile } = useAccount();
		await loadProfile();

		const success = await updateVisibility(true);

		expect(success).toBe(true);
		expect(useAppStore().updateUserVisibility).toHaveBeenCalledWith(true);
		expect(profile.value?.discoverable).toBe(true);
	});

	it("loads consent sessions and revokes a session", async () => {
		setupStore();
		mockOauth2Api.oauthProviderControllerListConsentSessions.mockResolvedValueOnce({
			data: [{ client_id: "client-1", client_name: "App 1", challenge: "ch-1" }],
		});
		mockOauth2Api.oauthProviderControllerRevokeConsentSession.mockResolvedValueOnce({});

		const { loadConsentSessions, revokeConsentSession, consentSessions } = useAccount();
		const sessions = await loadConsentSessions();

		expect(sessions).toHaveLength(1);
		expect(consentSessions.value[0].client_name).toBe("App 1");

		const success = await revokeConsentSession("client-1");
		expect(success).toBe(true);
		expect(consentSessions.value).toHaveLength(0);
	});

	it("reports a successful update even if refreshing the user afterwards fails", async () => {
		setupStore();
		mockAccountApi.accountControllerUpdateMyAccount.mockResolvedValueOnce({});
		vi.mocked(useAppStore().login).mockRejectedValueOnce(new Error("network"));

		const { loadProfile, updateProfile, profile, isUpdating } = useAccount();
		await loadProfile();
		const result = await updateProfile({ passwordOld: "currentPassword", email: "new@example.com" });

		expect(result).toEqual({ success: true });
		expect(profile.value?.email).toBe("new@example.com");
		expect(isUpdating.value).toBe(false);
	});

	it("replaces the profile with the saved values if reloading it after an update fails", async () => {
		setupStore();
		const { loadProfile, updateProfile, profile } = useAccount();
		await loadProfile();
		const previousProfile = profile.value;

		mockAccountApi.accountControllerUpdateMyAccount.mockResolvedValueOnce({});
		vi.mocked(useAppStore().login).mockRejectedValueOnce(new Error("network"));
		const result = await updateProfile({ passwordOld: "currentPassword", email: "new@example.com" });

		expect(result).toEqual({ success: true });
		expect(profile.value).not.toBe(previousProfile);
		expect(profile.value).toEqual(expect.objectContaining({ email: "new@example.com", firstName: "Max" }));
	});

	it("returns the server error message when the profile update fails", async () => {
		setupStore();
		mockAccountApi.accountControllerUpdateMyAccount.mockRejectedValueOnce({
			response: { data: { message: "Wrong password" } },
		});

		const { updateProfile, isUpdating } = useAccount();
		const result = await updateProfile({ passwordOld: "wrong" });

		expect(result).toEqual({ success: false, errorMessage: "Wrong password" });
		expect(isUpdating.value).toBe(false);
	});

	it("returns null when no user is loaded in the app store", async () => {
		setupStore();
		useAppStore().$patch({ meResponse: undefined });

		const { loadProfile, profile } = useAccount();

		expect(await loadProfile()).toBeNull();
		expect(profile.value).toBeNull();
	});

	it("returns false and keeps the profile when the visibility update fails", async () => {
		setupStore();
		vi.mocked(useAppStore().updateUserVisibility).mockResolvedValueOnce(false);
		const { loadProfile, updateVisibility, profile, isUpdating } = useAccount();
		await loadProfile();

		expect(await updateVisibility(true)).toBe(false);
		expect(profile.value?.discoverable).toBe(false);
		expect(isUpdating.value).toBe(false);
	});

	it("flags an error when consent sessions cannot be loaded", async () => {
		setupStore();
		mockOauth2Api.oauthProviderControllerListConsentSessions.mockRejectedValueOnce(new Error("network"));

		const { loadConsentSessions, consentSessions, hasConsentSessionsError } = useAccount();
		await loadConsentSessions();

		expect(consentSessions.value).toEqual([]);
		expect(hasConsentSessionsError.value).toBe(true);
	});

	it("keeps the session list when revoking fails", async () => {
		setupStore();
		mockOauth2Api.oauthProviderControllerListConsentSessions.mockResolvedValueOnce({
			data: [{ client_id: "client-1", client_name: "App 1", challenge: "ch-1" }],
		});
		mockOauth2Api.oauthProviderControllerRevokeConsentSession.mockRejectedValueOnce(new Error("network"));

		const { loadConsentSessions, revokeConsentSession, consentSessions } = useAccount();
		await loadConsentSessions();

		expect(await revokeConsentSession("client-1")).toBe(false);
		expect(consentSessions.value).toHaveLength(1);
	});
});
