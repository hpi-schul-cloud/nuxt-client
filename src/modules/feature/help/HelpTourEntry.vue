<template>
	<!-- Placeholder for the tour: only appears when FEATURE_HELP_TOUR_ENABLED is on and a tour is defined -->
	<div v-if="tours.length" class="help-tour-entry" data-testid="help-tour-entry">
		<slot :tours="tours" />
	</div>
</template>

<script setup lang="ts">
import { useHelpTour } from "./help-tour";

const { tours } = useHelpTour();
</script>
