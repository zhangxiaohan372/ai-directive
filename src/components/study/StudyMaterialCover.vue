<script setup lang="ts">
import { computed } from 'vue';

interface Props {
  title: string;
  category: string;
  serialCode?: string;
  stampText?: string;
  academicTheme?: 'math' | 'cs' | 'network' | 'econ' | 'linear-algebra';
  masteryRate?: number;
  isDark?: boolean;
  variant?: 'standard' | 'book3d';
}

const props = withDefaults(defineProps<Props>(), {
  serialCode: 'DOC-01',
  stampText: '核心讲义',
  academicTheme: 'math',
  masteryRate: 80,
  isDark: false,
  variant: 'standard',
});

const themeInfo = computed(() => {
  switch (props.academicTheme) {
    case 'math':
      return {
        code: 'MATH',
        shortTitle: '高等数学',
        discipline: '数学分析与微积分',
        badge: '数学',
        badgeClass: 'bg-[#F3E5CF] text-[#844C1D] dark:bg-[#3D2C1C] dark:text-[#E4B07B]',
        coverClass: 'bg-[#FAF6EC] text-[#281E17] dark:bg-[#1E1712] dark:text-[#F7F2EB]',
      };
    case 'cs':
      return {
        code: 'CS',
        shortTitle: '操作系统',
        discipline: '计算机体系与内核',
        badge: '计算机',
        badgeClass: 'bg-[#D6E0EC] text-[#294260] dark:bg-[#1E2B3C] dark:text-[#90B5DF]',
        // 依照高保真原型，操作系统采用典雅深青石内核蓝精装硬壳
        coverClass: 'bg-[#2E3B4E] text-[#F4F6F9] dark:bg-[#17202B] dark:text-[#E8EEF5]',
      };
    case 'network':
      return {
        code: 'NET',
        shortTitle: '计算机网络',
        discipline: '通信体系与协议',
        badge: '计算机',
        badgeClass: 'bg-[#DCE6F2] text-[#214972] dark:bg-[#1A2A3D] dark:text-[#8CB8E8]',
        coverClass: 'bg-[#F2F6FA] text-[#1F2E40] dark:bg-[#141E28] dark:text-[#EAF1F8]',
      };
    case 'linear-algebra':
      return {
        code: 'LINALG',
        shortTitle: '线性代数',
        discipline: '矩阵理论与几何变换',
        badge: '数学',
        badgeClass: 'bg-[#F3E5CF] text-[#844C1D] dark:bg-[#3D2C1C] dark:text-[#E4B07B]',
        coverClass: 'bg-[#FAF6EE] text-[#281E17] dark:bg-[#1E1712] dark:text-[#F7F2EB]',
      };
    case 'econ':
    default:
      return {
        code: 'ECON',
        shortTitle: '微观经济',
        discipline: '市场结构与博弈论',
        badge: '经济',
        badgeClass: 'bg-[#EAE4D8] text-[#5C4A3A] dark:bg-[#2C241E] dark:text-[#CBBBB0]',
        coverClass: 'bg-[#FAF6F0] text-[#281E17] dark:bg-[#1C1611] dark:text-[#F7F2EB]',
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
    class="book3d-wrapper relative w-full aspect-[3/4.2] rounded-none transition-all duration-300 select-none flex flex-col justify-between p-3.5 group cursor-pointer overflow-hidden border border-black/10 dark:border-white/10"
    :class="[themeInfo.coverClass]"
  >
    <!-- 左侧立体书脊厚度压痕 (Spine Gutter) -->
    <div class="absolute left-0 top-0 bottom-0 w-2.5 bg-gradient-to-r from-black/15 via-black/5 to-transparent pointer-events-none z-10" />
    <div class="absolute left-2.5 top-0 bottom-0 w-[1px] bg-black/10 dark:bg-white/10 pointer-events-none z-10" />

    <!-- 顶部：学科分类徽章（单色温润小药丸） -->
    <div class="flex items-center justify-start pl-1 relative z-10">
      <span class="text-[10px] font-serif font-medium px-2 py-0.5 rounded-none tracking-wider" :class="themeInfo.badgeClass">
        {{ themeInfo.badge }}
      </span>
    </div>

    <!-- 中部：典雅学术微图谱 (Minimal Academic Schematics) -->
    <div class="my-auto pl-1 flex flex-col items-center justify-center relative z-10 py-1">
      <h4 class="font-serif font-black text-sm tracking-widest mb-3 text-center leading-tight">
        {{ themeInfo.shortTitle }}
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
          <line x1="20" y1="15" x2="20" y2="17" class="text-amber-400 stroke-current" />
          <line x1="40" y1="24" x2="40" y2="26" class="text-amber-400 stroke-current" />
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
    class="relative h-40 w-full overflow-hidden select-none border-b border-theme-border/60 font-serif flex flex-col justify-between p-4 transition-colors duration-200 rounded-none"
    :class="[
      isDark
        ? 'bg-[#18120D] text-[#F7F2EB]'
        : 'bg-[#F9F5EC] text-[#281E17]'
    ]"
  >
    <!-- 左侧极细装订压线 (Subtle Book Spine Line) -->
    <div
      class="absolute left-2.5 top-0 bottom-0 w-[1px] opacity-30"
      :class="isDark ? 'bg-[#D4A244]' : 'bg-[#8F2414]'"
    />

    <!-- 顶部极简信息行：文献档号与完成度 -->
    <div class="flex items-center justify-between pl-3 text-xs">
      <span class="font-mono text-[11px] text-theme-muted tracking-wider uppercase">
        {{ serialCode }} · {{ themeInfo.code }}
      </span>

      <span
        class="font-mono text-[11px] px-1.5 py-0.5 border rounded-none"
        :class="masteryRate >= 80 ? 'border-emerald-600/40 text-emerald-600 dark:text-emerald-400' : 'border-amber-600/40 text-amber-700 dark:text-amber-400'"
      >
        掌握 {{ masteryRate }}%
      </span>
    </div>

    <!-- 讲义核心学科名与标识徽记 -->
    <div class="my-auto pl-3 pr-2 flex items-center justify-between">
      <div>
        <div class="text-[10px] font-mono opacity-60 uppercase tracking-widest mb-0.5">
          {{ themeInfo.discipline }}
        </div>
        <h3
          class="font-serif font-black text-base tracking-wider"
          :class="isDark ? 'text-[#FAF6F0]' : 'text-[#201811]'"
        >
          {{ themeInfo.shortTitle }}
        </h3>
      </div>
      <div class="px-2 py-0.5 rounded-none text-[10px] font-serif font-bold" :class="themeInfo.badgeClass">
        {{ themeInfo.badge }}
      </div>
    </div>

    <!-- 底部学科分类与页标 -->
    <div class="flex items-center justify-between pl-3 pt-2 border-t border-theme-border/40 text-[11px] text-theme-muted">
      <span>文献档案 · {{ serialCode }}</span>
      <span class="font-mono text-[10px]">P. 01-24</span>
    </div>
  </div>
</template>

<style scoped>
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
