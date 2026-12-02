<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { Clock, Target } from 'lucide-vue-next';
import StudyQuizWorkspace from '../components/study/StudyQuizWorkspace.vue';
import { useTheme } from '../composables/useTheme';
import { sound } from '../utils/audio';

const router = useRouter();
const { themeMode } = useTheme();

const elapsedSeconds = ref(0);
let timerInterval: any = null;

onMounted(() => {
  timerInterval = setInterval(() => {
    elapsedSeconds.value++;
  }, 1000);
});

onUnmounted(() => {
  if (timerInterval) clearInterval(timerInterval);
});

const formatTimer = (totalSeconds: number): string => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const onGoHome = () => {
  sound.playPaperRustle();
  router.push('/');
};
</script>

<template>
  <div class="h-full w-full flex-1 min-h-0 flex flex-col font-serif select-none bg-theme-desk text-theme-ink overflow-hidden">
    <!-- Contextual Focus Strip in Practice Mode (轻薄紧凑顶栏) -->
    <div
      class="h-8 px-4 sm:px-8 border-b border-theme-border/70 bg-theme-card/60 backdrop-blur-xs flex items-center justify-between text-xs font-serif shrink-0 select-none"
    >
      <div class="flex items-center gap-2">
        <div class="flex items-center gap-1.5 text-theme-accent font-bold">
          <Target class="w-3.5 h-3.5" />
          <span>薄弱考点专项强化模式</span>
        </div>
        <span class="text-theme-border hidden sm:inline">·</span>
        <span class="text-theme-muted hidden sm:inline">攻坚考点: 3 项待巩固</span>
      </div>

      <div class="flex items-center gap-3">
        <div class="flex items-center gap-1.5 font-mono text-xs text-theme-ink">
          <Clock class="w-3.5 h-3.5 text-theme-muted" />
          <span>{{ formatTimer(elapsedSeconds) }}</span>
        </div>
      </div>
    </div>

    <!-- Main Workspace -->
    <main class="flex-1 min-h-0 flex flex-col overflow-hidden">
      <StudyQuizWorkspace
        :themeMode="themeMode"
        @backToLibrary="onGoHome"
      />
    </main>
  </div>
</template>
