<script setup lang="ts">
import { computed } from 'vue';
import { CheckCircle2, AlertCircle, FileSearch, ShieldCheck } from 'lucide-vue-next';

interface Props {
  verified?: boolean;
  confidence?: number;
  sourceLabel?: string;
  isDark?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  verified: true,
  confidence: 99,
  sourceLabel: '高等数学讲义 · 极限存在准则',
  isDark: false,
});
</script>

<template>
  <div
    class="flex items-center justify-between flex-wrap gap-2 py-1.5 px-0.5 text-xs font-serif select-none border-b border-theme-border/60 mb-2"
  >
    <!-- Left: Status with Icon + Refined Serif Text (No solid color blocks!) -->
    <div class="flex items-center gap-2">
      <div v-if="verified" class="flex items-center gap-1.5 text-theme-ink">
        <CheckCircle2
          class="w-3.5 h-3.5 shrink-0 text-theme-success"
        />
        <span class="font-bold">已通过原文出处比对校验</span>
        <span class="text-[11px] font-mono text-theme-muted">
          (置信度 {{ confidence }}%)
        </span>
      </div>

      <div v-else class="flex items-center gap-1.5 text-theme-ink">
        <AlertCircle
          class="w-3.5 h-3.5 shrink-0 text-theme-warning"
        />
        <span class="font-bold text-theme-warning">
          未在原文检索到直接证据
        </span>
        <span class="text-[11px] text-theme-muted">
          建议结合文献第 2 节复核
        </span>
      </div>
    </div>

    <!-- Right: Source Document Label -->
    <div class="flex items-center gap-1.5 text-[11px] text-theme-muted font-serif">
      <FileSearch class="w-3 h-3 text-theme-accent shrink-0" />
      <span class="truncate max-w-44 sm:max-w-64">{{ sourceLabel }}</span>
    </div>
  </div>
</template>
