<script setup lang="ts">
import { useRouter } from 'vue-router';
import StudyQuizWorkspace from '../components/study/StudyQuizWorkspace.vue';
import { useTheme } from '../composables/useTheme';
import { sound } from '../utils/audio';

const router = useRouter();
const { themeMode } = useTheme();

const onGoHome = () => {
  sound.playPaperRustle();
  router.push('/');
};
</script>

<template>
  <div class="h-dvh w-full flex flex-col font-serif select-none bg-theme-desk text-theme-ink overflow-hidden">
    <!-- Main Manuscript Dual-Page Workspace -->
    <main class="flex-1 min-h-0 flex flex-col overflow-hidden">
      <StudyQuizWorkspace
        :themeMode="themeMode"
        @backToLibrary="onGoHome"
      />
    </main>
  </div>
</template>
