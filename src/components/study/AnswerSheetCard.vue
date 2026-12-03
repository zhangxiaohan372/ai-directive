<script setup lang="ts">
import { computed } from 'vue';
import { CheckCircle2, Bookmark, HelpCircle, Sparkles, Check } from 'lucide-vue-next';
import { sound } from '../../utils/audio';

export interface AnswerItemStatus {
  id: number;
  questionNumber: number;
  isAnswered: boolean;
  isCorrect?: boolean;
  isMastered?: boolean;
  isMarked?: boolean;
}

interface Props {
  items: AnswerItemStatus[];
  currentIndex: number;
  isDark?: boolean;
  hideHeader?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  isDark: false,
  hideHeader: false,
});

const emit = defineEmits<{
  (e: 'selectQuestion', index: number): void;
  (e: 'submitAll'): void;
}>();

const answeredCount = computed(() => props.items.filter((i) => i.isAnswered).length);
const masteredCount = computed(() => props.items.filter((i) => i.isMastered).length);

const handleItemClick = (index: number) => {
  sound.playPaperRustle();
  emit('selectQuestion', index);
};
</script>

<template>
  <div class="transition-all font-serif select-none space-y-3">
    <!-- Header (hidden when embedded in drawer) -->
    <div v-if="!hideHeader" class="flex items-center justify-between pb-2.5 border-b border-theme-border/60">
      <div class="flex items-center gap-2">
        <div class="w-2 h-2 rounded-none rotate-45 bg-theme-accent" />
        <h4 class="font-bold text-xs sm:text-sm text-theme-ink tracking-wide">答题卡 · 进度索引</h4>
      </div>
      <div class="flex items-center gap-2 text-xs font-serif text-theme-muted">
        <span>已答 {{ answeredCount }}/{{ items.length }}</span>
        <span>·</span>
        <span class="text-theme-accent font-bold">掌握 {{ masteredCount }}</span>
      </div>
    </div>

    <!-- Status Legend -->
    <div class="flex items-center gap-3 text-[11px] text-theme-muted mb-3 flex-wrap">
      <div class="flex items-center gap-1">
        <span
          class="w-3.5 h-3.5 rounded-none border border-theme-accent bg-theme-accent/20 text-theme-accent flex items-center justify-center font-mono text-[9px] font-bold"
        >
          1
        </span>
        <span>当前</span>
      </div>

      <div class="flex items-center gap-1">
        <span
          class="w-3.5 h-3.5 rounded-none border border-theme-border-strong bg-theme-card-subtle text-theme-ink font-mono text-[9px] flex items-center justify-center"
        >
          <Check class="w-2.5 h-2.5" />
        </span>
        <span>已作答</span>
      </div>

      <div class="flex items-center gap-1">
        <span
          class="w-3.5 h-3.5 rounded-none border border-dashed border-theme-border/80 font-mono text-[9px] flex items-center justify-center text-theme-muted"
        >
          -
        </span>
        <span>未答</span>
      </div>

      <div class="flex items-center gap-1">
        <span
          class="w-3.5 h-3.5 rounded-none border border-theme-accent bg-theme-accent/20 text-theme-accent font-mono text-[9px] flex items-center justify-center"
        >
          <Sparkles class="w-2 h-2" />
        </span>
        <span>已掌握</span>
      </div>
    </div>

    <!-- Question Grid -->
    <div class="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 gap-2 mb-3">
      <button
        v-for="(item, idx) in items"
        :key="item.id"
        type="button"
        @click="handleItemClick(idx)"
        class="h-9 rounded-none border font-mono text-xs font-bold flex items-center justify-center relative transition-all cursor-pointer group"
        :class="[
          idx === currentIndex
            ? 'border-theme-accent bg-theme-accent/25 text-theme-accent ring-2 ring-theme-accent/30 shadow-xs font-black'
            : item.isMastered
            ? 'border-theme-accent/60 bg-theme-accent/10 text-theme-accent font-bold'
            : item.isAnswered
            ? 'border-theme-border-strong bg-theme-card-subtle text-theme-ink'
            : 'border-dashed border-theme-border/80 text-theme-muted hover:border-theme-accent/50 hover:bg-theme-surface'
        ]"
        :title="`第 ${item.questionNumber} 题 - ${item.isMastered ? '已掌握' : item.isAnswered ? '已作答' : '未作答'}`"
      >
        <span>{{ item.questionNumber }}</span>

        <!-- Mastered Mini Wax Seal Dot -->
        <span
          v-if="item.isMastered"
          class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-none bg-theme-accent ring-1 ring-theme-desk"
          title="已盖火漆签章"
        />

        <!-- Marked Flag -->
        <span
          v-else-if="item.isMarked"
          class="absolute -top-1 -right-1 w-2 h-2 rounded-none bg-warn"
          title="标记疑难"
        />
      </button>
    </div>

    <!-- Quick Submit / Finish CTA -->
    <div class="pt-2 border-t border-theme-border/60 flex items-center justify-between">
      <span class="text-[11px] text-theme-muted">
        {{ answeredCount === items.length ? '全部题目已答完，可交卷' : `尚有 ${items.length - answeredCount} 题未答` }}
      </span>
      <button
        type="button"
        @click="emit('submitAll')"
        class="text-xs font-serif font-bold text-theme-accent hover:underline flex items-center gap-1 cursor-pointer"
      >
        <span>提交学案</span>
        <CheckCircle2 class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</template>
