<script setup lang="ts">
import { computed } from 'vue';
import { Quote, ExternalLink } from 'lucide-vue-next';
import { sound } from '../../utils/audio';
import KaTeXFormula from '../common/KaTeXFormula.vue';

interface Props {
  quoteText: string;
  paragraphIndex: number;
  confidenceScore?: number;
  isDark?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  confidenceScore: 98,
  isDark: false,
});

const emit = defineEmits<{
  (e: 'locate', paragraphIndex: number): void;
  (e: 'update:confidenceScore', value: number): void;
}>();

const handleLocate = () => {
  sound.playPaperRustle();
  emit('locate', props.paragraphIndex);
};
</script>

<template>
  <div
    class="relative rounded-none p-3 sm:p-3.5 my-3 border border-theme-border-strong bg-theme-card-subtle/80 transition-all cursor-pointer group hover:border-theme-accent shadow-xs"
    @click="handleLocate"
    title="点击快速在左页高亮并定位原文出处"
  >
    <!-- Top Meta Row -->
    <div class="flex items-center justify-between gap-2 mb-1.5 select-none">
      <div class="flex items-center gap-1.5 text-xs font-serif font-bold text-theme-accent">
        <Quote class="w-3.5 h-3.5 shrink-0 rotate-180" />
        <span>讲义文献证据 · 第 §{{ paragraphIndex + 1 }} 段</span>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          class="text-xs font-serif text-theme-muted group-hover:text-theme-accent flex items-center gap-1 transition-colors cursor-pointer"
        >
          <span>定位原文对应段落</span>
          <ExternalLink class="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    </div>

    <!-- Quote Content with KaTeX support -->
    <blockquote
      class="text-xs sm:text-sm font-serif leading-relaxed italic pl-2 border-l-2 text-theme-ink border-theme-accent/60"
    >
      “<KaTeXFormula :content="quoteText" />”
    </blockquote>
  </div>
</template>
