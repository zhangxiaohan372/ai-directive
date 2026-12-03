<script setup lang="ts">
interface Props {
  isDark?: boolean;
  showBookmark?: boolean;
}

withDefaults(defineProps<Props>(), {
  isDark: false,
  showBookmark: true,
});
</script>

<template>
  <div class="w-full h-full max-w-7xl max-h-full relative flex items-stretch book-chassis select-none min-h-0 overflow-hidden">
    <!-- 物理硬书壳底垫与左右侧边层叠纸张厚度 (Fore-edge Page Stacking) -->
    <div class="book-board w-full h-full max-h-full min-h-0 flex flex-col lg:flex-row items-stretch relative rounded-none overflow-hidden border border-theme-border/80 bg-theme-card shadow-dossier">
      <!-- 顶部丝织书签带 (Ribbon Bookmark) -->
      <div v-if="showBookmark" class="book-ribbon-bookmark" />

      <!-- ══════════════════════════════════════════════
           LEFT PAGE: 左页对开精读手稿
           ══════════════════════════════════════════════ -->
      <article class="w-full lg:w-1/2 flex-1 h-full max-h-full min-h-0 flex flex-col justify-between relative book-page book-left-page p-3 sm:p-5 lg:p-6 overflow-hidden">
        <!-- 左页眉 -->
        <header v-if="$slots['left-header']" class="book-page-header flex items-center justify-between pb-1.5 mb-2 border-b border-theme-border/50 shrink-0">
          <slot name="left-header" />
        </header>

        <!-- 左页主体正文 -->
        <div class="flex-1 min-h-0 overflow-y-auto book-text-body pr-2 scrollbar-kraft space-y-3">
          <slot name="left" />
        </div>

        <!-- 左页脚 -->
        <footer v-if="$slots['left-footer']" class="book-page-footer flex items-center justify-between pt-1.5 mt-1.5 border-t border-theme-border/50 shrink-0">
          <slot name="left-footer" />
        </footer>
      </article>

      <!-- ══════════════════════════════════════════════
           CENTRAL SPINE GUTTER: 真实书脊中缝曲率与凹陷阴影
           ══════════════════════════════════════════════ -->
      <div class="book-spine-gutter" />

      <!-- ══════════════════════════════════════════════
           RIGHT PAGE: 右页出题/拆解/答题手稿
           ══════════════════════════════════════════════ -->
      <article class="w-full lg:w-1/2 flex-1 h-full max-h-full min-h-0 flex flex-col justify-between relative book-page book-right-page p-3 sm:p-5 lg:p-6 overflow-hidden">
        <!-- 右页眉 -->
        <header v-if="$slots['right-header']" class="book-page-header flex items-center justify-between pb-1.5 mb-2 border-b border-theme-border/50 shrink-0">
          <slot name="right-header" />
        </header>

        <!-- 右页主体正文 -->
        <div class="flex-1 min-h-0 overflow-y-auto book-text-body pr-2 scrollbar-kraft flex flex-col justify-between">
          <slot name="right" />
        </div>

        <!-- 右页脚 -->
        <footer v-if="$slots['right-footer']" class="book-page-footer flex items-center justify-between pt-1.5 mt-1.5 border-t border-theme-border/50 shrink-0">
          <slot name="right-footer" />
        </footer>
      </article>
    </div>

    <!-- 侧切口标签插槽 (Fore-edge Tabs) -->
    <slot name="fore-edge" />
  </div>
</template>

<style scoped>
@reference "../../index.css";

/* 书体底垫与纸张侧边叠层厚度 */
.book-chassis {
  perspective: 1200px;
}

.book-board {
  background-color: var(--bg-card);
  border: 1px solid var(--border-strong);
  /* 侧边多层叠纸物理厚度阴影 (Fore-edge Stacking) */
  box-shadow:
    0 1px 1px rgba(0, 0, 0, 0.05),
    4px 0 0 -1px var(--bg-card-subtle),
    5px 0 0 -1px var(--border-subtle),
    8px 0 0 -2px var(--bg-card-subtle),
    9px 0 0 -2px var(--border-subtle),
    0 20px 40px -10px rgba(0, 0, 0, 0.35);
}

:global([data-theme="dark"]) .book-board,
:global(.dark) .book-board {
  box-shadow:
    0 1px 1px rgba(0, 0, 0, 0.5),
    4px 0 0 -1px var(--bg-card-subtle),
    5px 0 0 -1px var(--border-subtle),
    8px 0 0 -2px var(--bg-desk),
    9px 0 0 -2px var(--border-subtle),
    0 25px 50px -12px rgba(0, 0, 0, 0.9);
}

/* 顶部丝织书签带 (Ribbon Bookmark) */
.book-ribbon-bookmark {
  position: absolute;
  top: -8px;
  left: 50%;
  transform: translateX(-50%);
  width: 16px;
  height: 58px;
  background: linear-gradient(
    to right,
    var(--book-ribbon-1),
    var(--book-ribbon-2),
    var(--book-ribbon-3),
    var(--book-ribbon-2),
    var(--book-ribbon-4)
  );
  box-shadow: 1px 3px 6px rgba(0, 0, 0, 0.35);
  z-index: 25;
  clip-path: polygon(0 0, 100% 0, 100% 86%, 50% 100%, 0 86%);
}

:global([data-theme="dark"]) .book-ribbon-bookmark,
:global(.dark) .book-ribbon-bookmark {
  box-shadow: 1px 3px 6px rgba(0, 0, 0, 0.7);
}

/* 左右书页 */
.book-page {
  background-color: var(--bg-card);
  height: 100%;
  max-height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}

/* 左页向中缝微微下弯之阴影 */
.book-left-page {
  background-image: linear-gradient(to right, transparent 86%, rgba(0, 0, 0, 0.08) 100%);
}

:global([data-theme="dark"]) .book-left-page,
:global(.dark) .book-left-page {
  background-image: linear-gradient(to right, transparent 86%, rgba(0, 0, 0, 0.35) 100%);
}

/* 右页向中缝微微下弯之阴影 */
.book-right-page {
  background-image: linear-gradient(to left, transparent 86%, rgba(0, 0, 0, 0.08) 100%);
}

:global([data-theme="dark"]) .book-right-page,
:global(.dark) .book-right-page {
  background-image: linear-gradient(to left, transparent 86%, rgba(0, 0, 0, 0.35) 100%);
}

/* 中缝装订深陷凹槽 (Gutter) */
.book-spine-gutter {
  display: none;
}

@media (min-width: 1024px) {
  .book-spine-gutter {
    display: block;
    width: 2px;
    background: linear-gradient(to bottom, rgba(0, 0, 0, 0.25), rgba(0, 0, 0, 0.4) 50%, rgba(0, 0, 0, 0.25));
    box-shadow:
      -3px 0 6px rgba(0, 0, 0, 0.15),
      3px 0 6px rgba(0, 0, 0, 0.15);
    position: relative;
    z-index: 10;
  }

  :global([data-theme="dark"]) .book-spine-gutter,
  :global(.dark) .book-spine-gutter {
    background: linear-gradient(to bottom, rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0.9) 50%, rgba(0, 0, 0, 0.6));
    box-shadow:
      -4px 0 8px rgba(0, 0, 0, 0.6),
      4px 0 8px rgba(0, 0, 0, 0.6);
  }
}

/* 书本正文滚动区 (严格限制于页面内，保全页脚物理对齐) */
.book-text-body {
  flex: 1 1 0%;
  min-height: 0;
  height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>
