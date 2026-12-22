import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { $axios } from "@/utils/api";

export type HelpdeskMessageType = "problem" | "wish";

export const useHelpdesk = () => {
	const { execute, isRunning: isSending } = useSafeAxiosTask();

	// multipart like the legacy form: the generated client cannot send the attachments
	const sendMessage = async (type: HelpdeskMessageType, formData: FormData): Promise<boolean> => {
		const { success } = await execute(() => $axios.post(`/v3/helpdesk/${type}`, formData));

		return success;
	};

	return { sendMessage, isSending };
};
