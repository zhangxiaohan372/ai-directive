<script setup lang="ts">
import { computed } from 'vue';
import { useTheme } from '../../composables/useTheme';
import paperDossierBg from '../../assets/images/login_paper_dossier_bg.png';
import woodDeskTexture from '../../assets/images/desk_wood_texture_1793537194042.jpg';

interface Props {
  variant?: 'dual' | 'desk' | 'kraft';
  fixed?: boolean;
  deskOpacity?: number;
  kraftOpacity?: number;
  spotlight?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'dual',
  fixed: false,
  deskOpacity: 0.55,
  kraftOpacity: 0.08,
  spotlight: true,
});

const { themeMode } = useTheme();
const isDark = computed(() => themeMode.value === 'dark');

// 实木案台极淡木纹微质感层 (克制物理质感，大幅降低强度让书籍成为主角)
const woodTextureStyle = computed(() => ({
  backgroundImage: `url(${woodDeskTexture})`,
  opacity: isDark.value ? 0.06 : 0.025,
}));

// 宣纸与牛皮纸纤维叠加层 (极淡轻盈纤维，避免喧宾夺主)
const kraftPaperStyle = computed(() => ({
  backgroundImage: `url(${paperDossierBg})`,
  opacity: isDark.value ? 0.02 : 0.025,
}));
</script>

<template>
  <div
    :class="[
      fixed ? 'fixed inset-0 pointer-events-none z-0' : 'relative w-full min-h-screen',
      'overflow-hidden select-none font-serif text-theme-ink transition-colors duration-300'
    ]"
  >
    <!-- Layer 1: 胡桃木/橡木案台微纹理 (纯桌色微纹理) -->
    <div
      v-if="variant === 'dual' || variant === 'desk'"
      class="absolute inset-0 bg-repeat pointer-events-none mix-blend-soft-light"
      :style="woodTextureStyle"
    />

    <!-- Layer 2: 牛皮纸纤维层 -->
    <div
      v-if="variant === 'dual' || variant === 'kraft'"
      class="absolute inset-0 bg-cover bg-center bg-no-repeat pointer-events-none transition-all duration-700 mix-blend-overlay"
      :style="kraftPaperStyle"
    />

    <!-- Layer 3: 聚光暗角与书台专注光晕 (极度柔和，突出主体书案) -->
    <div
      v-if="spotlight"
      class="absolute inset-0 pointer-events-none"
      :class="[
        isDark
          ? 'bg-radial from-amber-950/10 via-stone-950/20 to-stone-950/50'
          : 'bg-radial from-amber-50/20 via-transparent to-stone-200/20'
      ]"
    />

    <!-- Layer 4: 内容插槽 -->
    <div v-if="!fixed" class="relative z-10 w-full h-full">
      <slot />
    </div>
  </div>
</template>

<style scoped>
@reference "../../index.css";
</style>
