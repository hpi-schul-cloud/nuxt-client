import { AccountProfileData, ConsentSessionResponse, UpdateProfilePayload, UpdateProfileResult } from "./types";
import { $axios } from "@/utils/api";
import { AccountApiFactory, Oauth2ApiFactory } from "@api-server";
import { useAppStore, useAppStoreRefs } from "@data-app";
import { computed, ref } from "vue";

export const useAccount = () => {
	const appStore = useAppStore();
	const { user, isStudent, systemId } = useAppStoreRefs();

	const accountApi = AccountApiFactory(undefined, "/v3", $axios);
	const oauth2Api = Oauth2ApiFactory(undefined, "/v3", $axios);

	const profile = ref<AccountProfileData | null>(null);
	const consentSessions = ref<ConsentSessionResponse[]>([]);
	const hasConsentSessionsError = ref(false);
	const isUpdating = ref(false);

	const isSSO = computed(() => Boolean(systemId.value));

	// The profile comes from the /me data the app store loads at login and refreshes after a save
	const loadProfile = async (): Promise<AccountProfileData | null> => {
		const me = user.value;
		if (!me) return null;

		profile.value = {
			id: me.id,
			firstName: me.firstName,
			lastName: me.lastName,
			email: me.email,
			isSSO: isSSO.value,
			isStudent: isStudent.value,
			discoverable: me.discoverable,
		};

		return profile.value;
	};

	const updateProfile = async (payload: UpdateProfilePayload): Promise<UpdateProfileResult> => {
		isUpdating.value = true;
		try {
			await accountApi.accountControllerUpdateMyAccount(payload);
		} catch (error: unknown) {
			const axiosError = error as { response?: { data?: { message?: string } } };
			isUpdating.value = false;
			return { success: false, errorMessage: axiosError?.response?.data?.message };
		}

		// The changes are saved at this point, so a failed refresh must not be reported as a failed save
		const isProfileRefreshed = await appStore
			.login()
			.then(loadProfile)
			.then((refreshedProfile) => refreshedProfile !== null)
			.catch(() => false);
		if (!isProfileRefreshed && profile.value) {
			// A new object resets the form, so the old password is not resubmitted with the next save
			const { email, firstName, lastName } = payload;
			profile.value = {
				...profile.value,
				email: email ?? profile.value.email,
				firstName: firstName ?? profile.value.firstName,
				lastName: lastName ?? profile.value.lastName,
			};
		}
		isUpdating.value = false;
		return { success: true };
	};

	const updateVisibility = async (discoverable: boolean): Promise<boolean> => {
		isUpdating.value = true;
		const success = await appStore.updateUserVisibility(discoverable);
		if (success && profile.value) {
			profile.value.discoverable = discoverable;
		}
		isUpdating.value = false;
		return success;
	};

	const loadConsentSessions = async (): Promise<ConsentSessionResponse[]> => {
		try {
			const response = await oauth2Api.oauthProviderControllerListConsentSessions();
			consentSessions.value = response.data || [];
			hasConsentSessionsError.value = false;
		} catch {
			consentSessions.value = [];
			hasConsentSessionsError.value = true;
		}
		return consentSessions.value;
	};

	const revokeConsentSession = async (clientId: string): Promise<boolean> => {
		try {
			await oauth2Api.oauthProviderControllerRevokeConsentSession(clientId);
			consentSessions.value = consentSessions.value.filter((session) => session.client_id !== clientId);
			return true;
		} catch {
			return false;
		}
	};

	return {
		profile,
		consentSessions,
		hasConsentSessionsError,
		isUpdating,
		isSSO,
		loadProfile,
		updateProfile,
		updateVisibility,
		loadConsentSessions,
		revokeConsentSession,
	};
};
