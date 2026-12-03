<script setup lang="ts">
import { computed } from 'vue';
import { BookMarked, CheckCircle2, AlertCircle, CircleDot, ArrowRight } from 'lucide-vue-next';
import { sound } from '../../utils/audio';

export interface KnowledgeNode {
  id: string;
  title: string;
  level: number;
  masteryRate: number; // 0 - 100
  questionCount: number;
  children?: KnowledgeNode[];
}

interface Props {
  nodes: KnowledgeNode[];
  activeNodeId?: string;
  isDark?: boolean;
  hideHeader?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  isDark: false,
  hideHeader: false,
});

const emit = defineEmits<{
  (e: 'selectNode', node: KnowledgeNode): void;
}>();

const masteredCount = computed(() => props.nodes.filter((n) => n.masteryRate >= 80).length);
const weakCount = computed(() => props.nodes.length - masteredCount.value);

const handleSelect = (node: KnowledgeNode) => {
  sound.playPaperRustle();
  emit('selectNode', node);
};
</script>

<template>
  <div class="transition-all font-serif select-none space-y-2.5">
    <!-- Header with statistics (hidden when embedded in drawer) -->
    <div v-if="!hideHeader" class="flex items-center justify-between pb-2.5 border-b border-theme-border/60">
      <div class="flex items-center gap-2">
        <BookMarked class="w-4 h-4 text-theme-accent" />
        <h4 class="font-bold text-xs sm:text-sm text-theme-ink tracking-wide">
          考点目录 · 掌握状态大纲
        </h4>
      </div>

      <!-- 统计徽章 -->
      <div class="flex items-center gap-2 text-xs font-mono">
        <span class="px-2 py-0.5 rounded-none border border-ok/30 bg-ok-bg text-ok font-bold text-[10px]">
          {{ masteredCount }} 达标
        </span>
        <span class="px-2 py-0.5 rounded-none border border-warn/30 bg-warn-bg text-warn font-bold text-[10px]">
          {{ weakCount }} 待加强
        </span>
      </div>
    </div>

    <!-- Tree Node List with Visual Progress and Explicit Status -->
    <div class="space-y-2">
      <div
        v-for="node in nodes"
        :key="node.id"
        @click="handleSelect(node)"
        class="p-2.5 sm:p-3 rounded-none border transition-all cursor-pointer group flex flex-col gap-1.5"
        :class="[
          node.id === activeNodeId
            ? 'border-theme-accent bg-theme-accent/8 ring-1 ring-theme-accent/30 shadow-xs'
            : 'border-theme-border/60 bg-theme-surface/70 hover:border-theme-accent/50 hover:bg-theme-card-subtle'
        ]"
      >
        <!-- 考点标题与状态标签 -->
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <!-- 达标 / 待加强 / 研习中 图标 -->
            <CheckCircle2
              v-if="node.masteryRate >= 80"
              class="w-4 h-4 shrink-0 text-ok"
            />
            <AlertCircle
              v-else
              class="w-4 h-4 shrink-0 text-warn"
            />

            <span class="text-xs sm:text-sm font-serif font-bold text-theme-ink truncate">
              {{ node.title }}
            </span>
          </div>

          <!-- 当前研习态或掌握度标签 -->
          <div class="flex items-center gap-1.5 shrink-0">
            <span
              v-if="node.id === activeNodeId"
              class="px-2 py-0.5 rounded-none text-[11px] font-serif font-bold bg-theme-accent text-theme-on-accent"
            >
              当前考点
            </span>
            <span
              v-else
              class="px-2 py-0.5 rounded-none text-[10px] font-mono font-bold border"
              :class="[
                node.masteryRate >= 80
                  ? 'border-ok/30 bg-ok-bg text-ok'
                  : 'border-warn/30 bg-warn-bg text-warn'
              ]"
            >
              {{ node.masteryRate >= 80 ? '已掌握' : '待强化' }} {{ node.masteryRate }}%
            </span>
          </div>
        </div>

        <!-- 考点掌握度进度条与考题数量 -->
        <div class="flex items-center gap-3 pt-1">
          <div class="h-1.5 flex-1 bg-theme-border/30 rounded-none overflow-hidden">
            <div
              class="h-full rounded-none transition-all duration-300"
              :class="node.masteryRate >= 80 ? 'bg-ok' : 'bg-warn'"
              :style="{ width: `${node.masteryRate}%` }"
            />
          </div>
          <span class="text-[10px] font-mono text-theme-muted shrink-0 flex items-center gap-1">
            <span>{{ node.questionCount }} 题</span>
            <ArrowRight class="w-2.5 h-2.5 opacity-60 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </div>
      </div>
    </div>

    <!-- Footnote clarifying historical status vs current quiz session -->
    <div class="mt-3.5 pt-2.5 border-t border-theme-border/50 flex items-center justify-between text-[11px] text-theme-muted font-sans">
      <span>* 点击考点可直接定位至对应讲义段落与考题</span>
      <span class="font-mono text-theme-accent font-bold">达标线 ≥80%</span>
    </div>
  </div>
</template>
