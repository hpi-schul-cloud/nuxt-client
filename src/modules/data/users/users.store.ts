import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { $axios } from "@/utils/api";
import { RoleName, UserListResponse, UserResponse } from "@api-server";
import { notifySuccess, notifyWarning } from "@data-app";
import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

export type UserCreationFields = { firstName: string; lastName: string; email: string };

export type UserCreatingData = UserCreationFields & {
	role: RoleName.TEACHER | RoleName.STUDENT;
	sendRegistration: boolean;
	birthday?: Date;
};

type UserCreationResult = {
	id: string;
	invitation: "not-requested" | "sent" | "failed";
};

type RegistrationEmailsResult = {
	queued: number;
	blocked: number;
};

export const useUsersStore = defineStore("usersStore", () => {
	const { t } = useI18n();
	const { execute } = useSafeAxiosTask();

	const userType = ref<RoleName.STUDENT | RoleName.TEACHER>(RoleName.STUDENT);
	const userList = ref<UserResponse[]>([]);
	const deletingProgress = ref<{ active: boolean; percent: number }>({
		active: false,
		percent: 0,
	});
	const qrLinks = ref<{ title?: string; qrContent: string }[]>([]);
	const pagination = ref({
		limit: 0,
		skip: 0,
		total: 0,
	});
	const selectedIds = ref<string[]>([]);

	const isDeleting = computed(() => deletingProgress.value.active);
	const deletedPercent = computed(() => deletingProgress.value.percent);
	const userTypePath = computed(() => (userType.value === RoleName.STUDENT ? "students" : "teachers"));
	const usersApi = computed(() => `/v3/users/admin/${userTypePath.value}`);

	const init = (type: RoleName.STUDENT | RoleName.TEACHER) => {
		userType.value = type;
		selectedIds.value = [];
	};

	const fetchUsers = async (query: { $limit: number; $skip: number; $sort: object }) => {
		const { result } = await execute(() => $axios.get<UserListResponse>(usersApi.value, { params: query }));

		const { data, ...paginationResponse } = result?.data || {
			data: [],
			limit: 0,
			skip: 0,
			total: 0,
		};
		userList.value = data;
		pagination.value = paginationResponse;
	};

	const deleteUsers = async (userIds: string | string[]) => {
		deletingProgress.value.active = true;
		deletingProgress.value.percent = 0;

		const ids = Array.isArray(userIds) ? userIds : [userIds];
		const chunkSize = 5;
		const numChunks = Math.ceil(ids.length / chunkSize);

		for (let i = 0; i < numChunks; i++) {
			const percent = ((i + 1) * chunkSize * 100) / (numChunks * chunkSize);
			const chunkIds = ids.slice(i * chunkSize, i * chunkSize + chunkSize);
			await $axios.delete(`/v3/deletionRequestsPublic`, {
				params: { ids: chunkIds },
			});
			chunkIds.forEach((id) => {
				userList.value = userList.value.filter((user) => user._id !== id);
			});
			deletingProgress.value.percent = percent;
		}

		deletingProgress.value.active = false;
	};

	const createUser = async (
		userData: UserCreatingData
	): Promise<{ result: UserCreationResult | undefined; error: unknown }> => {
		const errorMessage =
			userType.value === RoleName.STUDENT
				? t("pages.administration.students.new.error")
				: t("pages.administration.teachers.new.error");
		const successMessage =
			userType.value === RoleName.STUDENT
				? t("pages.administration.students.new.success")
				: t("pages.administration.teachers.new.success");

		const { result, error } = await execute(
			() => $axios.post<UserCreationResult>("/v3/users/admin/school-users", userData),
			errorMessage
		);

		if (!error) {
			notifySuccess(successMessage);
			if (result?.data.invitation === "failed") {
				notifyWarning(t("pages.administration.sendMail.error", 1));
			}
		}

		return {
			result: result?.data,
			error,
		};
	};

	const sendRegistrationLink = async (payload: { userIds: string[]; selectionType: string }) => {
		const { success, result } = await execute(
			() => $axios.post<RegistrationEmailsResult>("/v3/users/admin/registration-emails", { userIds: payload.userIds }),
			t("pages.administration.sendMail.error", payload.userIds.length)
		);

		if (!success || !result?.data) return;
		const { queued, blocked } = result.data;
		const message = t("pages.administration.sendMail.summary", { queued, blocked });
		if (blocked > 0 || queued === 0) {
			notifyWarning(message);
		} else {
			notifySuccess(message);
		}
	};

	const getQrRegistrationLinks = async (payload: { userIds: string[]; selectionType: string }) => {
		const { success, result } = await execute(
			() => $axios.post("/v1/users/qrRegistrationLink", { ...payload, roleName: userType.value }),
			t("pages.administration.printQr.error", payload.userIds.length)
		);

		if (!success) return;
		qrLinks.value = result?.data || [];
	};

	const resetState = () => {
		userList.value = [];
		deletingProgress.value = { active: false, percent: 0 };
		qrLinks.value = [];
		pagination.value = { limit: 0, skip: 0, total: 0 };
	};

	return {
		userType,
		userList,
		deletingProgress,
		qrLinks,
		pagination,
		selectedIds,
		isDeleting,
		deletedPercent,
		init,
		fetchUsers,
		deleteUsers,
		createUser,
		sendRegistrationLink,
		getQrRegistrationLinks,
		resetState,
	};
});
