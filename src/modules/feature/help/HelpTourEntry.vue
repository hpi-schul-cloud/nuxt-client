<template>
	<!-- Platzhalter für den Rundgang: erscheint erst, wenn FEATURE_HELP_TOUR_ENABLED an ist und eine Tour definiert ist -->
	<div v-if="tours.length" class="help-tour-entry" data-testid="help-tour-entry">
		<slot :tours="tours" />
	</div>
</template>

<script setup lang="ts">
import { useHelpTour } from "./help-tour";

const { tours } = useHelpTour();
</script>
