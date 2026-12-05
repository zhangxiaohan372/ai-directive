<script setup lang="ts">
import { computed } from 'vue';

interface Props {
  title: string;
  category: string;
  serialCode?: string;
  stampText?: string;
  academicTheme?: 'math' | 'cs' | 'network' | 'econ' | 'linear-algebra';
  masteryRate?: number;
  pageMeta?: string;
  isDark?: boolean;
  variant?: 'standard' | 'book3d';
}

const props = withDefaults(defineProps<Props>(), {
  serialCode: 'DOC-01',
  stampText: '核心讲义',
  academicTheme: 'math',
  masteryRate: 0,
  pageMeta: '',
  isDark: false,
  variant: 'standard',
});

const displayShortTitle = computed(() => {
  const clean = (props.title || '').replace(/[《》]/g, '').trim();
  if (!clean) return themeInfo.value.shortTitle;
  return clean.length > 16 ? `${clean.slice(0, 16)}…` : clean;
});

const displayCategory = computed(() => {
  const clean = (props.category || '').trim();
  if (!clean) return themeInfo.value.discipline;
  return clean.length > 18 ? `${clean.slice(0, 18)}…` : clean;
});

const displayBadge = computed(() => {
  const clean = (props.category || '').trim();
  if (!clean) return themeInfo.value.badge;
  if (clean.includes('设计模式') || clean.includes('架构')) return '软件工程';
  if (clean.includes('数学') || clean.includes('代数')) return '数学';
  if (clean.includes('网络')) return '网络';
  if (clean.includes('经济')) return '经济';
  return clean.slice(0, 4);
});

const themeInfo = computed(() => {
  switch (props.academicTheme) {
    case 'math':
      return {
        code: 'MATH',
        shortTitle: '高等数学',
        discipline: '数学分析与微积分',
        badge: '数学',
        coverVariant: 'cover-math',
        badgeVariant: 'badge-warm',
      };
    case 'cs':
      return {
        code: 'CS',
        shortTitle: '操作系统',
        discipline: '计算机体系与内核',
        badge: '计算机',
        coverVariant: 'cover-cs',
        badgeVariant: 'badge-indigo',
      };
    case 'network':
      return {
        code: 'NET',
        shortTitle: '计算机网络',
        discipline: '通信体系与协议',
        badge: '计算机',
        coverVariant: 'cover-network',
        badgeVariant: 'badge-indigo',
      };
    case 'linear-algebra':
      return {
        code: 'LINALG',
        shortTitle: '线性代数',
        discipline: '矩阵理论与几何变换',
        badge: '数学',
        coverVariant: 'cover-linalg',
        badgeVariant: 'badge-warm',
      };
    case 'econ':
    default:
      return {
        code: 'ECON',
        shortTitle: '微观经济',
        discipline: '市场结构与博弈论',
        badge: '经济',
        coverVariant: 'cover-econ',
        badgeVariant: 'badge-neutral',
      };
  }
});
</script>

<template>
  <!-- ══════════════════════════════════════════════════════════════
       模式 A: 3D 实体精装立体书 (用于热门讲义推荐展台)
       ══════════════════════════════════════════════════════════════ -->
  <div
    v-if="variant === 'book3d'"
    class="book3d-wrapper relative w-full aspect-[3/4.2] rounded-none transition-all duration-300 select-none flex flex-col justify-between p-3.5 group cursor-pointer overflow-hidden border border-theme-border/80"
    :class="themeInfo.coverVariant"
  >
    <!-- 左侧立体书脊厚度压痕 (Spine Gutter) -->
    <div class="absolute left-0 top-0 bottom-0 w-2.5 bg-linear-to-r from-black/15 via-black/5 to-transparent pointer-events-none z-10" />
    <div class="absolute left-2.5 top-0 bottom-0 w-px bg-black/10 dark:bg-white/10 pointer-events-none z-10" />

    <!-- 顶部：学科分类徽章 -->
    <div class="flex items-center justify-start pl-1 relative z-10">
      <span class="cover-badge text-[11px] font-serif font-medium px-2 py-0.5 rounded-none tracking-wider truncate max-w-full" :class="themeInfo.badgeVariant">
        {{ displayBadge }}
      </span>
    </div>

    <!-- 中部：典雅学术微图谱 (Minimal Academic Schematics) -->
    <div class="my-auto pl-1 flex flex-col items-center justify-center relative z-10 py-1">
      <h4 class="font-serif font-black text-xs sm:text-sm tracking-wide mb-3 text-center leading-snug line-clamp-2 px-1">
        {{ displayShortTitle }}
      </h4>

      <!-- 矢量几何学术插图 -->
      <div class="w-16 h-12 flex items-center justify-center opacity-75 group-hover:opacity-100 transition-opacity">
        <!-- 数学：微积分极值与切线 -->
        <svg v-if="academicTheme === 'math'" viewBox="0 0 60 40" class="w-full h-full stroke-current fill-none stroke-[1.2]">
          <path d="M 5,35 L 55,35 M 10,5 L 10,38" stroke-dasharray="1 1" class="opacity-40" />
          <path d="M 8,30 C 20,32 28,10 52,14" />
          <line x1="16" y1="28" x2="40" y2="10" stroke-width="1" class="text-theme-accent stroke-current" />
        </svg>

        <!-- 计算机网络：数据报流动与协议波形 -->
        <svg v-else-if="academicTheme === 'network'" viewBox="0 0 60 40" class="w-full h-full stroke-current fill-none stroke-[1.2]">
          <rect x="8" y="8" width="44" height="24" rx="2" stroke-dasharray="2 1" class="opacity-30" />
          <path d="M 10,26 C 22,26 26,14 36,14 C 44,14 48,26 50,26" />
          <circle cx="26" cy="14" r="2" class="fill-current text-theme-accent" />
          <circle cx="36" cy="14" r="2" class="fill-current text-theme-accent" />
        </svg>

        <!-- 线性代数：三维矩阵空间坐标轴 -->
        <svg v-else-if="academicTheme === 'linear-algebra'" viewBox="0 0 60 40" class="w-full h-full stroke-current fill-none stroke-[1.2]">
          <line x1="30" y1="4" x2="30" y2="36" />
          <line x1="8" y1="26" x2="52" y2="26" />
          <line x1="14" y1="34" x2="46" y2="10" class="text-theme-accent stroke-current" />
          <rect x="22" y="16" width="16" height="12" stroke-dasharray="1 1" class="opacity-40" />
        </svg>

        <!-- 操作系统：并发线程与内核分层结构 -->
        <svg v-else-if="academicTheme === 'cs'" viewBox="0 0 60 40" class="w-full h-full stroke-current fill-none stroke-[1.2]">
          <rect x="10" y="8" width="40" height="7" rx="1" class="opacity-80" />
          <rect x="10" y="17" width="40" height="7" rx="1" class="opacity-60" />
          <rect x="10" y="26" width="40" height="7" rx="1" class="opacity-40" />
          <line x1="20" y1="15" x2="20" y2="17" class="text-warn stroke-current" />
          <line x1="40" y1="24" x2="40" y2="26" class="text-warn stroke-current" />
        </svg>

        <!-- 经济学：供给需求均衡曲线 -->
        <svg v-else viewBox="0 0 60 40" class="w-full h-full stroke-current fill-none stroke-[1.2]">
          <line x1="8" y1="6" x2="8" y2="34" />
          <line x1="8" y1="34" x2="52" y2="34" />
          <path d="M 12,10 L 48,30" class="opacity-60" />
          <path d="M 12,30 L 48,10" class="text-theme-accent stroke-current" />
        </svg>
      </div>
    </div>

    <!-- 底部：微缩留白（符合实体书页边距） -->
    <div class="h-1.5 relative z-10" />
  </div>

  <!-- ══════════════════════════════════════════════════════════════
       模式 B: 标准抽印本卡片封皮 (用于主书架卡片网格)
       ══════════════════════════════════════════════════════════════ -->
  <div
    v-else
    class="relative h-40 w-full overflow-hidden select-none border-b border-theme-border/60 font-serif flex flex-col justify-between p-4 transition-colors duration-200 rounded-none bg-theme-card-subtle text-theme-ink"
  >
    <!-- 左侧极细装订压线 (Subtle Book Spine Line) -->
    <div class="absolute left-2.5 top-0 bottom-0 w-px bg-theme-accent/40" />

    <!-- 顶部极简信息行：文献档号与完成度 -->
    <div class="flex items-center justify-between pl-3 text-xs">
      <span class="font-mono text-[11px] text-theme-muted tracking-wider uppercase">
        {{ serialCode }} · {{ themeInfo.code }}
      </span>

      <span
        class="font-mono text-[11px] px-1.5 py-0.5 border rounded-none font-semibold"
        :class="masteryRate >= 80 ? 'border-ok/40 bg-ok-bg/70 text-ok' : 'border-warn/40 bg-warn-bg/70 text-warn'"
      >
        掌握 {{ masteryRate }}%
      </span>
    </div>

    <!-- 讲义核心学科名与标识徽记 -->
    <div class="my-auto pl-3 pr-2 flex items-center justify-between gap-2">
      <div class="min-w-0 flex-1">
        <div class="text-[11px] font-sans text-theme-muted tracking-wide mb-0.5 truncate">
          {{ displayCategory }}
        </div>
        <h3 class="font-serif font-black text-sm sm:text-base tracking-wide text-theme-ink line-clamp-2 leading-snug">
          {{ displayShortTitle }}
        </h3>
      </div>
      <div class="cover-badge px-2 py-0.5 rounded-none text-[11px] font-serif font-bold shrink-0" :class="themeInfo.badgeVariant">
        {{ displayBadge }}
      </div>
    </div>

    <!-- 底部学科分类与页标 -->
    <div class="flex items-center justify-between pl-3 pt-2 border-t border-theme-border/40 text-[11px] text-theme-muted">
      <span>文献档案 · {{ serialCode }}</span>
      <span class="font-mono text-[11px]">{{ pageMeta || '已入库' }}</span>
    </div>
  </div>
</template>

<style scoped>
@reference "../../index.css";

/* 3D 典籍布面封面色系（与全站暖宣纸/深胡桃木体系和谐统一） */
.cover-math,
.cover-linalg {
  background-color: var(--bg-surface);
  color: var(--text-primary);
}

.cover-network {
  background-color: #EFECE6;
  color: #24303C;
}

:global([data-theme="dark"]) .cover-network,
:global(.dark) .cover-network {
  background-color: #1A2128;
  color: #E8EEF2;
}

.cover-cs {
  background-color: #2C3644;
  color: #F4EFE6;
}

:global([data-theme="dark"]) .cover-cs,
:global(.dark) .cover-cs {
  background-color: #1A222C;
  color: #EAE4D8;
}

.cover-econ {
  background-color: var(--bg-card-subtle);
  color: var(--text-primary);
}

.badge-warm {
  background-color: var(--brand-soft);
  color: var(--color-accent);
  border: 1px solid var(--border-subtle);
}

.badge-indigo {
  background-color: rgba(43, 92, 138, 0.14);
  color: var(--focus);
  border: 1px solid rgba(43, 92, 138, 0.28);
}

:global([data-theme="dark"]) .badge-indigo,
:global(.dark) .badge-indigo {
  background-color: rgba(127, 176, 224, 0.16);
  color: var(--focus);
  border: 1px solid rgba(127, 176, 224, 0.30);
}

.cover-cs .badge-indigo {
  background-color: rgba(244, 239, 230, 0.14);
  color: #F4EFE6;
  border-color: rgba(244, 239, 230, 0.25);
}

.badge-neutral {
  background-color: var(--bg-card-subtle);
  color: var(--text-secondary);
  border: 1px solid var(--border-subtle);
}

/* 3D 实体立图书本投影与物理侧纸叠加 (Physical Book Depth) */
.book3d-wrapper {
  box-shadow:
    -3px 0 6px -1px rgba(0, 0, 0, 0.12),
    3px 4px 12px -2px rgba(40, 20, 10, 0.14),
    5px 6px 18px -4px rgba(0, 0, 0, 0.08);
}

.book3d-wrapper:hover {
  transform: translateY(-4px) scale(1.02);
  box-shadow:
    -4px 0 8px -1px rgba(0, 0, 0, 0.18),
    4px 8px 18px -2px rgba(40, 20, 10, 0.22),
    8px 12px 24px -4px rgba(0, 0, 0, 0.12);
}

:global([data-theme="dark"]) .book3d-wrapper,
:global(.dark) .book3d-wrapper {
  box-shadow:
    -3px 0 6px -1px rgba(0, 0, 0, 0.6),
    3px 6px 16px -2px rgba(0, 0, 0, 0.8),
    0 10px 24px -4px rgba(0, 0, 0, 0.9);
}

:global([data-theme="dark"]) .book3d-wrapper:hover,
:global(.dark) .book3d-wrapper:hover {
  box-shadow:
    -4px 0 8px -1px rgba(0, 0, 0, 0.8),
    4px 10px 22px -2px rgba(0, 0, 0, 0.95),
    0 14px 30px -4px rgba(0, 0, 0, 1);
}
</style>
