<template>
	<VList role="feed" lines="two" class="overflow-hidden">
		<TransitionGroup class="overflow-hidden" name="anim-tasks" tag="ul">
			<li v-for="task in tasks" :key="task.id" class="tasks-list-item mb-2" data-testid="task-item">
				<slot :task="task" />
			</li>
		</TransitionGroup>

		<div v-if="hasPagination" :key="paginationRequestCompleted" v-intersect="loadMore" aria-hidden="true" />
		<VBtn v-if="hasPagination && hasLoadMoreError" class="my-4" variant="text" @click="emit('load-more-tasks')">
			{{ t("common.actions.retry") }}
		</VBtn>
		<div v-if="showSpinner" class="d-flex justify-center my-10">
			<VProgressCircular indeterminate />
		</div>
	</VList>
	<VContainer v-if="tasks.length === 0">
		<EmptyState :title="t('pages.tasks.state.empty')">
			<template #media> <TasksEmptyStateSvg /></template>
		</EmptyState>
	</VContainer>
</template>

<script setup lang="ts">
import { TaskResponse } from "@api-server";
import { EmptyState, TasksEmptyStateSvg } from "@ui-empty-state";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = withDefaults(
	defineProps<{
		tasks: TaskResponse[];
		hasPagination?: boolean;
		isLoadingMoreItems?: boolean;
		hasLoadMoreError?: boolean;
		paginationRequestCompleted?: number;
	}>(),
	{ hasPagination: false, isLoadingMoreItems: false, hasLoadMoreError: false, paginationRequestCompleted: 0 }
);
const { t } = useI18n();
const emit = defineEmits<{ "load-more-tasks": [] }>();

const showSpinner = computed(() => props.hasPagination && props.isLoadingMoreItems);
const loadMore = (isIntersecting: boolean) => {
	if (isIntersecting && !props.isLoadingMoreItems && !props.hasLoadMoreError) emit("load-more-tasks");
};
</script>
<style lang="scss" scoped>
.tasks-list-item:not(:last-child) {
	border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

li {
	list-style-type: none;
	margin-left: 0;
	padding-left: 0;
}

.anim-tasks {
	&-move,
	&-enter-active,
	&-leave-active {
		transition: all 0.25s ease;
	}

	&-enter-from,
	&-leave-to {
		opacity: 0;
		transform: translateX(30px);
	}

	&-leave-active {
		position: absolute;
	}
}
</style>
