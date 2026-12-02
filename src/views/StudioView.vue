<script setup lang="ts">
import { useRouter } from 'vue-router';
import MaterialExtractWorkspace from '../components/studio/MaterialExtractWorkspace.vue';
import { useTheme } from '../composables/useTheme';
import { sound } from '../utils/audio';

const router = useRouter();
const { themeMode } = useTheme();

const onConfirmAndStudy = () => {
  sound.playClueFound();
  router.push('/study');
};

const onBackToPortal = () => {
  sound.playPaperRustle();
  router.push('/');
};
</script>

<template>
  <div class="h-full w-full flex-1 min-h-0 flex flex-col font-serif select-none bg-theme-desk text-theme-ink overflow-hidden">
    <!-- Main Workspace -->
    <main class="flex-1 min-h-0 flex flex-col overflow-hidden">
      <MaterialExtractWorkspace
        :themeMode="themeMode"
        @confirmAndStudy="onConfirmAndStudy"
        @backToLibrary="onBackToPortal"
      />
    </main>
  </div>
</template>
