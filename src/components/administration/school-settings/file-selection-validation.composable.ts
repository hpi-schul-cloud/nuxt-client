import { nextTick, useTemplateRef } from "vue";
import { VFileInput } from "vuetify/components";

/**
 * Opening the file picker blurs the input, so validating on blur shows the required error before a file could be picked.
 * Use with validate-on="submit" on the input and call validateSelectedFile on update:model-value.
 */
export const useFileSelectionValidation = (inputRefName: string) => {
	const fileInput = useTemplateRef<InstanceType<typeof VFileInput>>(inputRefName);

	const validateSelectedFile = async () => {
		// the input gets the new value with the next render
		await nextTick();
		await fileInput.value?.validate();
	};

	return { validateSelectedFile };
};
