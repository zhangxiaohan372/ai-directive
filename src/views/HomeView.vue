<script setup lang="ts">
import { useRouter } from 'vue-router';
import HomePortal from './Home/HomePortal.vue';
import { useTheme } from '../composables/useTheme';

const router = useRouter();
const { themeMode, toggleTheme } = useTheme();

const onStartSinglePlayer = (materialId?: number) => {
  if (materialId !== undefined && materialId !== null) {
    router.push({ path: '/study', query: { materialId: String(materialId) } });
  } else {
    router.push('/study');
  }
};

const onOpenLobby = () => {
  router.push('/lobby');
};

const onOpenStudio = (materialId?: number) => {
  if (materialId !== undefined && materialId !== null) {
    router.push({ path: '/studio', query: { materialId: String(materialId) } });
  } else {
    router.push('/studio');
  }
};
</script>

<template>
  <HomePortal
    :themeMode="themeMode"
    @startSinglePlayer="onStartSinglePlayer"
    @openLobby="onOpenLobby"
    @openStudio="onOpenStudio"
    @toggleTheme="toggleTheme"
  />
</template>
