<script setup lang="ts">
import { useRouter } from 'vue-router';
import MasteryAnalyticsWorkspace from '../components/analytics/MasteryAnalyticsWorkspace.vue';
import { useTheme } from '../composables/useTheme';
import { sound } from '../utils/audio';

const router = useRouter();
const { themeMode } = useTheme();

const onGoHome = () => {
  sound.playPaperRustle();
  router.push('/');
};

const onStartPractice = () => {
  sound.playClueFound();
  router.push('/practice');
};
</script>

<template>
  <div class="flex-1 flex flex-col font-serif select-none bg-theme-desk text-theme-ink">
    <!-- Main Workspace -->
    <main class="flex-1 flex flex-col">
      <MasteryAnalyticsWorkspace
        :themeMode="themeMode"
        @startPractice="onStartPractice"
        @backToLibrary="onGoHome"
      />
    </main>
  </div>
</template>
