<template>
	<DefaultWireframe
		:headline="t('pages.administration.classes.createSuccessor')"
		:breadcrumbs="breadcrumbs"
		max-width="short"
	>
		<ClassForm
			v-if="isReady"
			:is-successor="true"
			:initial-data="initialFormData"
			:school-year-options="schoolYearOptions"
			:teacher-options="teacherOptions"
			:loading="isMutating"
			@submit="onSubmit"
		/>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import ClassForm, { ClassFormData } from "@/components/administration/ClassForm.vue";
import { buildPageTitle } from "@/utils/pageTitle";
import { useClassFormOptions, useGroupClasses } from "@data-group";
import { DefaultWireframe } from "@ui-layout";
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const props = defineProps({
	classId: {
		type: String,
		required: true,
	},
});

const { t } = useI18n();
const router = useRouter();

const { fetchSuccessorProposal, createClass, isMutating } = useGroupClasses();
const { schoolYearOptions, teacherOptions, defaultTeacherIds, loadTeachers, isAdmin } = useClassFormOptions();

const breadcrumbs = [
	{
		title: t("pages.administration.classes.index.title"),
		to: "/administration/groups/classes",
	},
	{
		title: t("pages.administration.classes.createSuccessor"),
		disabled: true,
	},
];

document.title = buildPageTitle(t("pages.administration.classes.createSuccessor"));

const initialFormData = ref<Partial<ClassFormData>>({});
const predecessor = ref<string>();
const userIds = ref<string[]>([]);
const isReady = ref(false);

onMounted(async () => {
	const [, proposal] = await Promise.all([loadTeachers(), fetchSuccessorProposal(props.classId)]);
	if (proposal) {
		const isCustom = !proposal.gradeLevel;
		initialFormData.value = {
			year: proposal.year ?? "",
			teacherIds: [...new Set([...(proposal.teacherIds ?? []), ...defaultTeacherIds.value])],
			isCustom,
			gradeLevel: proposal.gradeLevel,
			classSuffix: proposal.gradeLevel ? proposal.name : "",
			customName: !proposal.gradeLevel ? proposal.name : "",
			keepYear: !!proposal.year,
		};
		predecessor.value = proposal.predecessor;
		userIds.value = proposal.userIds ?? [];
		isReady.value = true;
	}
});

const onSubmit = async (payload: { name: string; gradeLevel?: number; year?: string; teacherIds?: string[] }) => {
	const { success, data } = await createClass({
		...payload,
		userIds: userIds.value,
		predecessor: predecessor.value,
	});
	if (success) {
		if (isAdmin.value) {
			router.push("/administration/groups/classes");
		} else {
			const classId = data?._id ?? data?.id;
			if (classId) {
				router.push(`/administration/classes/${classId}/manage`);
			} else {
				router.push("/administration/groups/classes");
			}
		}
	}
};
</script>
