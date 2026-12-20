import { BoardImportJobResponse } from "@api-board-import";
import { Ref, ref, watch } from "vue";

// A dialog keeps the content of the last job while it closes.
export const useBoardImportShownJob = (
	job: Ref<BoardImportJobResponse | undefined>
): Ref<BoardImportJobResponse | undefined> => {
	const shownJob = ref<BoardImportJobResponse>();
	watch(
		job,
		(newJob) => {
			if (newJob) shownJob.value = newJob;
		},
		{ immediate: true }
	);

	return shownJob;
};
