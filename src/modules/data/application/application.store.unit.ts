import { useAppStore, useAppStoreRefs } from "./application.store";
import { HttpStatusCode } from "@/types/enum/http-status-code.enum";
import { initializeAxios } from "@/utils/api";
import {
	createTestEnvStore,
	meResponseFactory,
	mockApiResponse,
	mockAxiosInstance,
	mockBroadcastChannel,
	mockedPiniaStoreTyping,
} from "@@/tests/test-utils";
import { createTestSchoolStore } from "@@/tests/test-utils/factory/school-test.utils";
import {
	LanguageType,
	MeApiFactory,
	MeResponse,
	Permission,
	RoleName,
	SuccessfulResponse,
	UserApiFactory,
} from "@api-server";
import { ApplicationError, useSchoolStore } from "@data-app";
import { createTestingPinia } from "@pinia/testing";
import { logger } from "@util-logger";
import { AxiosInstance, AxiosPromise } from "axios";
import { DeepPartial } from "fishery";
import { setActivePinia } from "pinia";
import { beforeEach, describe, expect, Mocked, vi } from "vitest";

const broadcastChannelMock = mockBroadcastChannel();

vi.mock("@api-server");
const mockedMeApi = vi.mocked(MeApiFactory);

vi.mock("@api-file-storage");
const mockedUserApi = vi.mocked(UserApiFactory);

describe("useApplicationStore", () => {
	let axiosMock: Mocked<AxiosInstance>;

	beforeEach(() => {
		const pinia = createTestingPinia({ stubActions: false });
		setActivePinia(pinia);

		createTestEnvStore({ JWT_TIMEOUT_SECONDS: 7200 });
		createTestSchoolStore();
		const schoolStore = mockedPiniaStoreTyping(useSchoolStore);
		schoolStore.fetchSchoolDetails.mockResolvedValue({ success: true, result: undefined, error: undefined });

		axiosMock = mockAxiosInstance();
		axiosMock.defaults = { headers: { common: {} } } as AxiosInstance["defaults"];
		initializeAxios(axiosMock);

		Object.defineProperty(globalThis, "location", {
			value: { replace: vi.fn() },
			writable: true,
		});

		Object.defineProperty(globalThis, "localStorage", {
			value: { clear: vi.fn() },
			writable: true,
		});

		Object.defineProperty(document, "cookie", {
			value: "",
			writable: true,
			configurable: true,
		});
	});

	const doMockMeApiData = (data: MeResponse) => {
		mockedMeApi.mockReturnValue({
			meControllerMe(): AxiosPromise<MeResponse> {
				return Promise.resolve(mockApiResponse({ data }));
			},
			meControllerUpdateMePreferences: vi.fn(),
			meControllerUpdateMeVisibility: vi.fn(),
		});
	};

	const doMockUserApiData = (data: SuccessfulResponse) => {
		const mockChangeLanguage = vi.fn().mockResolvedValue(mockApiResponse({ data }));

		mockedUserApi.mockReturnValue({
			userControllerChangeLanguage: mockChangeLanguage,
		});

		return { mockChangeLanguage };
	};

	const setup = async (meResponseData?: DeepPartial<MeResponse>) => {
		const meResponse = meResponseFactory.build(meResponseData);
		doMockMeApiData(meResponse);
		await useAppStore().login();
		return { meResponse };
	};

	describe("state", () => {
		it("should return default locale when no user locale is set", () => {
			expect(useAppStore().locale).toBe(LanguageType.DE);
		});

		it("should return false for role checks initially", () => {
			expect(useAppStore().isTeacher).toBe(false);
			expect(useAppStore().isStudent).toBe(false);
			expect(useAppStore().isExternalPerson).toBe(false);
		});

		it("should return correct computed from meResponse", async () => {
			const { meResponse } = await setup({
				user: { id: "test-user-id", firstName: "Test" },
				school: { id: "school-123", name: "Test School" },
				roles: [
					{ id: "1", name: RoleName.TEACHER },
					{ id: "2", name: RoleName.SUPERHERO },
				],
				permissions: [Permission.COURSE_CREATE, Permission.HOMEWORK_CREATE],
				systemId: "system-super-hero",
			});

			expect(useAppStore().user).toStrictEqual(meResponse.user);
			expect(useAppStore().school).toEqual(meResponse.school);
			expect(useAppStore().userRoles).toEqual([RoleName.TEACHER, RoleName.SUPERHERO]);
			expect(useAppStore().userPermissions).toEqual([Permission.COURSE_CREATE, Permission.HOMEWORK_CREATE]);
			expect(useAppStore().systemId).toEqual("system-super-hero");
		});

		describe("role checks", () => {
			it("should correctly identify teacher role", async () => {
				await setup({ roles: [{ id: "any", name: RoleName.TEACHER }] });

				expect(useAppStore().isTeacher).toBe(true);
				expect(useAppStore().isStudent).toBe(false);
				expect(useAppStore().isExternalPerson).toBe(false);
			});

			it("should correctly identify student role", async () => {
				await setup({ roles: [{ id: "any", name: RoleName.STUDENT }] });

				expect(useAppStore().isTeacher).toBe(false);
				expect(useAppStore().isStudent).toBe(true);
				expect(useAppStore().isExternalPerson).toBe(false);
			});

			it("should correctly identify external person role", async () => {
				await setup({
					roles: [
						{ id: "any", name: RoleName.EXTERNAL_PERSON },
						{ id: "any", name: RoleName.TEACHER },
					],
				});

				expect(useAppStore().isTeacher).toBe(true);
				expect(useAppStore().isStudent).toBe(false);
				expect(useAppStore().isExternalPerson).toBe(true);
			});
		});
	});

	describe("hasPermission helper", () => {
		it("should return computed that checks if user has specific permission", () => {
			const hasSchoolEdit = useAppStore().hasPermission(Permission.SCHOOL_EDIT);
			const hasUserUpdate = useAppStore().hasPermission(Permission.USER_UPDATE);

			expect(hasSchoolEdit.value).toBe(false);
			expect(hasUserUpdate.value).toBe(false);

			useAppStore().$patch({
				meResponse: {
					permissions: [Permission.SCHOOL_EDIT, Permission.USER_CREATE],
				},
			});

			expect(hasSchoolEdit.value).toBe(true);
			expect(hasUserUpdate.value).toBe(false);
		});
	});

	describe("login action", () => {
		it("should successfully login and update store state", async () => {
			await setup({ language: LanguageType.ES });

			expect(useAppStore().isLoggedIn).toBe(true);
			expect(useAppStore().locale).toBe(LanguageType.ES);
			expect(document.cookie).toContain("USER_LANG=es");
		});

		it("should overwrite an existing language cookie on login", async () => {
			document.cookie = "USER_LANG=en";

			await setup({ language: LanguageType.ES });

			expect(document.cookie).toContain("USER_LANG=es");
			expect(document.cookie).not.toContain("USER_LANG=en");
		});

		it("should not log in on api error", async () => {
			const store = useAppStore();

			mockedMeApi.mockReturnValue({
				meControllerMe: vi.fn().mockRejectedValue(new Error("Me data not available.")),
				meControllerUpdateMePreferences: vi.fn(),
				meControllerUpdateMeVisibility: vi.fn(),
			});

			expect(store.isLoggedIn).toBe(false);

			try {
				await store.login();
			} catch {
				expect(store.isLoggedIn).toBe(false);
			}
		});
	});

	describe("logout action", () => {
		it("should redirect to default logout URL", () => {
			useAppStore().logout();
			expect(globalThis.location.replace).toHaveBeenCalledWith("/logout");
		});

		it("should redirect to custom logout URL", () => {
			useAppStore().logout("/logout-to");
			expect(globalThis.location.replace).toHaveBeenCalledWith("/logout-to");
		});

		it("should post logout message to broadcast channel", () => {
			useAppStore().logout();

			expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith("logout");
		});

		it("should call sendLogout before clearing session and redirecting", () => {
			const postCallOrder: string[] = [];
			broadcastChannelMock.postMessage.mockImplementation(() => postCallOrder.push("post"));
			broadcastChannelMock.close.mockImplementation(() => postCallOrder.push("close"));

			useAppStore().logout();

			expect(postCallOrder).toEqual(["post", "close"]);
		});

		it("should clean up to ensure garbage collection pristine storage", () => {
			useAppStore().logout();

			expect(broadcastChannelMock.close).toHaveBeenCalled();
			expect(localStorage.clear).toHaveBeenCalled();
		});
	});

	describe("updateUserLanguage action", () => {
		it("should successfully update user language", async () => {
			const { mockChangeLanguage } = doMockUserApiData({ successful: true });
			await useAppStore().updateUserLanguage(LanguageType.ES);
			expect(mockChangeLanguage).toHaveBeenCalled();
			expect(useAppStore().locale).toBe(LanguageType.ES);
		});

		it("should not update locale when API returns unsuccessful", async () => {
			doMockUserApiData({ successful: false });
			await useAppStore().updateUserLanguage(LanguageType.ES);
			expect(useAppStore().locale).toEqual(LanguageType.DE);
		});

		it("should handle API error and log it", async () => {
			const error = new Error("Cannot change user language.");
			mockedUserApi.mockReturnValue({
				userControllerChangeLanguage: vi.fn().mockRejectedValue(error),
			});

			logger.error = vi.fn();

			await useAppStore().updateUserLanguage(LanguageType.ES);

			expect(logger.error).toHaveBeenCalledWith(error);
			expect(useAppStore().locale).toEqual(LanguageType.DE);
		});
	});

	describe("handleApplicationError", () => {
		it("handles known status codes", () => {
			const store = useAppStore();

			store.handleApplicationError(HttpStatusCode.BadRequest);
			expect(store.applicationError?.translationKeyOrText).toBe("error.400");

			store.handleApplicationError(HttpStatusCode.InternalServerError);
			expect(store.applicationError?.translationKeyOrText).toBe("error.generic");
		});

		it.each([
			[HttpStatusCode.Unauthorized, "error.401"],
			[HttpStatusCode.Forbidden, "error.403"],
			[HttpStatusCode.NotFound, "error.404"],
			[HttpStatusCode.RequestTimeout, "error.408"],
		])("handles status code %s and returns translation key %s", (statusCode, expectedTranslationKey) => {
			const store = useAppStore();

			store.handleApplicationError(statusCode);

			expect(store.applicationError?.translationKeyOrText).toBe(expectedTranslationKey);
		});

		it("puts unknown error codes to generic", () => {
			useAppStore().handleApplicationError(999 as HttpStatusCode);
			expect(useAppStore().applicationError).toEqual({ status: 999, translationKeyOrText: "error.generic" });
		});

		it("overwrites error text messages when given", () => {
			useAppStore().handleApplicationError(HttpStatusCode.BadRequest, "custom.key");
			expect(useAppStore().applicationError).toEqual({
				status: HttpStatusCode.BadRequest,
				translationKeyOrText: "custom.key",
			});
		});
	});

	describe("handleUnknownError", () => {
		it("handles ApplicationError error objects", () => {
			const error: ApplicationError = {
				name: "ApplicationError",
				statusCode: HttpStatusCode.Forbidden,
				translationKey: "error.403",
				message: "",
			};
			useAppStore().handleUnknownError(error);
			expect(useAppStore().applicationError).toEqual({
				status: HttpStatusCode.Forbidden,
				translationKeyOrText: "error.403",
			});
		});

		it("puts generic error for unknown errors", () => {
			useAppStore().handleUnknownError(new Error("any error"));
			expect(useAppStore().applicationError).toEqual({
				status: HttpStatusCode.InternalServerError,
				translationKeyOrText: "error.generic",
			});
		});
	});

	describe("externalLogout action", () => {
		it("should redirect to external logout URL", () => {
			useAppStore().externalLogout();
			expect(globalThis.location.replace).toHaveBeenCalledWith("/logout/external");
		});
	});

	describe("updateUserVisibility action", () => {
		const setup = async ({ updateFails = false } = {}) => {
			const meResponse = meResponseFactory.build({ user: { discoverable: false } });
			const mockMe = vi.fn().mockResolvedValue(mockApiResponse({ data: meResponse }));
			const mockUpdateVisibility = updateFails
				? vi.fn().mockRejectedValue(new Error("Update failed"))
				: vi.fn().mockResolvedValue(mockApiResponse({ data: {} }));

			mockedMeApi.mockReturnValue({
				meControllerMe: mockMe,
				meControllerUpdateMePreferences: vi.fn(),
				meControllerUpdateMeVisibility: mockUpdateVisibility,
			});

			const store = useAppStore();
			await store.login();

			return { store, mockMe, mockUpdateVisibility };
		};

		it("should update visibility and set it on the user without reloading /me", async () => {
			const { store, mockMe, mockUpdateVisibility } = await setup();

			const success = await store.updateUserVisibility(true);

			expect(success).toBe(true);
			expect(mockUpdateVisibility).toHaveBeenCalledWith({ discoverable: true });
			expect(store.user?.discoverable).toBe(true);
			expect(mockMe).toHaveBeenCalledTimes(1); // only login call
		});

		it("should keep the user unchanged and return false when the update fails", async () => {
			const { store } = await setup({ updateFails: true });

			const success = await store.updateUserVisibility(true);

			expect(success).toBe(false);
			expect(store.user?.discoverable).toBe(false);
		});
	});

	describe("updateUserPreferences action", () => {
		it("should update preferences and refresh meResponse", async () => {
			const initialPreferences = { releaseDate: "2024-01-01T00:00:00.000Z" };
			const updatedPreferences = { releaseDate: "2024-06-01T00:00:00.000Z" };

			const meResponse = meResponseFactory.build({ preferences: initialPreferences });
			const updatedMeResponse = meResponseFactory.build({ preferences: updatedPreferences });

			const mockUpdatePreferences = vi.fn().mockResolvedValue(mockApiResponse({ data: {} }));
			const mockMe = vi
				.fn()
				.mockResolvedValueOnce(mockApiResponse({ data: meResponse }))
				.mockResolvedValueOnce(mockApiResponse({ data: updatedMeResponse }));

			mockedMeApi.mockReturnValue({
				meControllerMe: mockMe,
				meControllerUpdateMePreferences: mockUpdatePreferences,
				meControllerUpdateMeVisibility: vi.fn(),
			});

			const store = useAppStore();
			await store.login();

			await store.updateUserPreferences({ releaseDate: "2024-06-01T00:00:00.000Z" });

			expect(mockUpdatePreferences).toHaveBeenCalledWith({ releaseDate: "2024-06-01T00:00:00.000Z" });
			expect(mockMe).toHaveBeenCalledTimes(2);
			expect(store.userPreferences).toEqual(updatedPreferences);
		});

		it("should not refresh meResponse when update fails", async () => {
			const meResponse = meResponseFactory.build({ preferences: { releaseDate: "2024-01-01T00:00:00.000Z" } });

			const mockUpdatePreferences = vi.fn().mockRejectedValue(new Error("Update failed"));
			const mockMe = vi.fn().mockResolvedValue(mockApiResponse({ data: meResponse }));

			mockedMeApi.mockReturnValue({
				meControllerMe: mockMe,
				meControllerUpdateMePreferences: mockUpdatePreferences,
				meControllerUpdateMeVisibility: vi.fn(),
			});

			const store = useAppStore();
			await store.login();

			await store.updateUserPreferences({ releaseDate: "2024-06-01T00:00:00.000Z" });

			expect(mockMe).toHaveBeenCalledTimes(1); // only login call
			expect(store.userPreferences).toEqual({ releaseDate: "2024-01-01T00:00:00.000Z" });
		});

		it("should not update preferences when me refresh fails", async () => {
			const initialPreferences = { releaseDate: "2024-01-01T00:00:00.000Z" };
			const meResponse = meResponseFactory.build({ preferences: initialPreferences });

			const mockUpdatePreferences = vi.fn().mockResolvedValue(mockApiResponse({ data: {} }));
			const mockMe = vi
				.fn()
				.mockResolvedValueOnce(mockApiResponse({ data: meResponse }))
				.mockRejectedValueOnce(new Error("Me fetch failed"));

			mockedMeApi.mockReturnValue({
				meControllerMe: mockMe,
				meControllerUpdateMePreferences: mockUpdatePreferences,
				meControllerUpdateMeVisibility: vi.fn(),
			});

			const store = useAppStore();
			await store.login();

			await store.updateUserPreferences({ releaseDate: "2024-06-01T00:00:00.000Z" });

			expect(store.userPreferences).toEqual(initialPreferences);
		});
	});

	describe("clearApplicationError action", () => {
		it("should clear the application error", () => {
			const store = useAppStore();
			store.handleApplicationError(HttpStatusCode.BadRequest);

			expect(store.applicationError).toBeDefined();

			store.clearApplicationError();

			expect(store.applicationError).toBeUndefined();
		});
	});

	describe("useAppStoreRefs", () => {
		it("should return refs to store properties", () => {
			const refs = useAppStoreRefs();

			expect(refs.isLoggedIn).toBeDefined();
			expect(refs.locale).toBeDefined();
			expect(refs.userRoles).toBeDefined();
		});
	});

	describe("startTimer action", () => {
		describe("when JWT_TIMEOUT_SECONDS is set", () => {
			it("should set sessionTimeoutTimestamp based on JWT_TIMEOUT_SECONDS", () => {
				const store = useAppStore();
				const beforeTime = Date.now();

				store.startTimer();

				const afterTime = Date.now();
				const expectedMinTimestamp = beforeTime + 7200 * 1000;
				const expectedMaxTimestamp = afterTime + 7200 * 1000;

				expect(store.sessionTimeoutTimestamp).toBeGreaterThanOrEqual(expectedMinTimestamp);
				expect(store.sessionTimeoutTimestamp).toBeLessThanOrEqual(expectedMaxTimestamp);
			});

			it("should post timer update to broadcast channel", () => {
				const store = useAppStore();

				store.startTimer();

				expect(broadcastChannelMock.postMessage).toHaveBeenCalledWith("time-updated:7200");
			});
		});

		describe("when JWT_TIMEOUT_SECONDS is not set", () => {
			it("should use default timeout", () => {
				createTestEnvStore({ JWT_TIMEOUT_SECONDS: undefined });
				const store = useAppStore();
				const beforeTime = Date.now();
				const DEFAULT_TIMEOUT = 2 * 60 * 60; // 2 hours in seconds

				store.startTimer();

				const afterTime = Date.now();
				const expectedMinTimestamp = beforeTime + DEFAULT_TIMEOUT * 1000;
				const expectedMaxTimestamp = afterTime + DEFAULT_TIMEOUT * 1000;

				expect(store.sessionTimeoutTimestamp).toBeGreaterThanOrEqual(expectedMinTimestamp);
				expect(store.sessionTimeoutTimestamp).toBeLessThanOrEqual(expectedMaxTimestamp);
			});
		});
	});

	describe("stopTimer action", () => {
		it("should set sessionTimeoutTimestamp to null", () => {
			const store = useAppStore();

			store.startTimer();
			expect(store.sessionTimeoutTimestamp).not.toBeNull();

			store.stopTimer();

			expect(store.sessionTimeoutTimestamp).toBeNull();
		});
	});

	describe("broadcastChannel.onmessage handler", () => {
		let capturedOnMessageHandler: ((event: MessageEvent) => void) | null = null;

		beforeEach(() => {
			// Capture the onmessage handler when it's set
			let storedHandler: ((event: MessageEvent) => void) | null = null;

			class MockBroadcastChannelWithCapture implements BroadcastChannel {
				readonly name: string;
				addEventListener = vi.fn();
				removeEventListener = vi.fn();
				postMessage = broadcastChannelMock.postMessage;
				close = broadcastChannelMock.close;
				dispatchEvent = vi.fn();
				onmessageerror = null;

				get onmessage() {
					return storedHandler;
				}
				set onmessage(handler: ((event: MessageEvent) => void) | null) {
					storedHandler = handler;
					capturedOnMessageHandler = handler;
				}

				constructor(name: string) {
					this.name = name;
				}
			}

			Object.defineProperty(globalThis, "BroadcastChannel", {
				value: MockBroadcastChannelWithCapture,
				writable: true,
				configurable: true,
			});

			// Re-create the store to capture the handler
			useAppStore();
		});

		describe("when receiving logout message", () => {
			it("redirect to auto-logout URL", () => {
				expect(capturedOnMessageHandler).not.toBeNull();

				capturedOnMessageHandler!({ data: "logout" } as MessageEvent);

				expect(globalThis.location.replace).toHaveBeenCalledWith("/logout?auto-logout=true");
			});
		});

		describe("when receiving time-updated message", () => {
			describe("when receiving valid number", () => {
				it("should update sessionTimeoutTimestamp", () => {
					const store = useAppStore();
					const beforeTime = Date.now();

					expect(capturedOnMessageHandler).not.toBeNull();

					capturedOnMessageHandler!({ data: "time-updated:3600" } as MessageEvent);

					const afterTime = Date.now();
					const expectedMinTimestamp = beforeTime + 3600 * 1000;
					const expectedMaxTimestamp = afterTime + 3600 * 1000;

					expect(store.sessionTimeoutTimestamp).toBeGreaterThanOrEqual(expectedMinTimestamp);
					expect(store.sessionTimeoutTimestamp).toBeLessThanOrEqual(expectedMaxTimestamp);
				});
			});

			describe("when receiving invalid number", () => {
				it("should ignore the message", () => {
					const store = useAppStore();
					store.startTimer();
					const timestampBefore = store.sessionTimeoutTimestamp;

					capturedOnMessageHandler!({ data: "time-updated:invalid" } as MessageEvent);

					expect(store.sessionTimeoutTimestamp).toEqual(timestampBefore);
				});
			});
		});

		describe("when receiving unknown message", () => {
			it("should ignore the message", () => {
				capturedOnMessageHandler!({ data: "unknown-message" } as MessageEvent);

				expect(globalThis.location.replace).not.toHaveBeenCalled();
			});
		});
	});
});
