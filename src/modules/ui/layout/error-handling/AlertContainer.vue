<template>
	<div
		:class="{
			'alert-wrapper-mobile': isMobile,
			'alert-wrapper': !isMobile,
		}"
	>
		<transition-group :name="transition">
			<v-alert
				v-for="notification in notifierItems"
				:key="notification.id"
				:type="notification.status"
				:icon="statusIcons[notification.status]"
				class="alert"
				closable
				max-width="400"
				min-width="200"
				border="start"
				@click:close="onClose(notification)"
			>
				<div class="alert-text mr-2" data-testId="alert-text">
					<i18n-t
						v-if="notification.link || notification.replace"
						:keypath="notification.text"
						tag="span"
						scope="global"
					>
						<template v-if="notification.link" #link>
							<RouterLink data-testId="alert-link" :to="notification.link.to">
								{{ notification.link.text }}
							</RouterLink>
						</template>
						<template v-for="(value, key) in notification.replace" #[key]>
							{{ value }}
						</template>
					</i18n-t>

					<template v-else>
						{{ getNotificationText(notification.text) }}
					</template>
				</div>

				<VBtn
					v-if="notification.action"
					variant="text"
					color="primary"
					size="small"
					class="mt-1 px-0"
					data-testId="alert-action"
					@click="onAction(notification)"
				>
					{{ notification.action.text }}
				</VBtn>
			</v-alert>
		</transition-group>
	</div>
</template>

<script setup lang="ts">
import { i18nKeyExists } from "@/plugins/i18n";
import { Alert, AlertStatus, useNotificationStore } from "@data-app";
import { mdiAlert, mdiAlertCircle, mdiCheckCircle, mdiInformation } from "@icons/material";
import { storeToRefs } from "pinia";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";

const { notifierItems } = storeToRefs(useNotificationStore());
const { removeNotifier } = useNotificationStore();

const { xs: isMobile } = useDisplay();

const { t } = useI18n();

const transition = computed(() => (isMobile.value ? "scale-transition" : "scroll-x-reverse-transition"));

const statusIcons: { [status in AlertStatus]: string } = {
	success: mdiCheckCircle,
	warning: mdiAlert,
	error: mdiAlertCircle,
	info: mdiInformation,
};

const getNotificationText = (text: string) => (i18nKeyExists(text) ? t(text) : text);
const onClose = (notification: Alert) => {
	removeNotifier(notification.id);
	notification.onClose?.();
};
const onAction = (notification: Alert) => {
	removeNotifier(notification.id);
	notification.action?.handler();
};
</script>

<style lang="scss" scoped>
.alert-wrapper {
	position: fixed;
	top: var(--alert-wrapper-top, auto);
	right: 0;
	z-index: var(--z-notification);
	overflow: visible;
}

.alert-wrapper-mobile {
	position: fixed;
	right: 0;
	bottom: 5vh;
	left: 0;
	z-index: var(--z-notification);
	overflow: visible;
}

.alert {
	margin: 0 12px 12px 0;
	overflow: hidden;
	background-color: rgba(var(--v-theme-white)) !important;
}

:deep(.v-btn__content .v-icon),
.alert-text {
	color: rgba(var(--v-theme-on-background)) !important;
}
</style>
