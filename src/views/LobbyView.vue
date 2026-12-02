<script setup lang="ts">
import { useRouter } from 'vue-router';
import Lobby from './Lobby/Lobby.vue';
import { useGameState } from '../composables/useGameState';
import { sound } from '../utils/audio';

const router = useRouter();
const {
  roomState,
  handleCreateRoom,
  handleJoinRoom,
  handleAddBotPlayer,
} = useGameState();

const onStartGame = () => {
  sound.playClueFound();
  router.push('/game');
};

const onBackToHome = () => {
  sound.playPaperRustle();
  router.push('/');
};
</script>

<template>
  <div class="flex-1 flex flex-col font-serif select-none bg-theme-desk text-theme-ink">
    <main class="flex-1 max-w-5xl mx-auto w-full p-4 sm:p-8 flex items-center justify-center">
      <Lobby
        :roomId="roomState.roomId"
        :roomCode="roomState.roomCode"
        :players="roomState.players"
        :isHost="true"
        @startGame="onStartGame"
        @createRoom="handleCreateRoom"
        @joinRoom="handleJoinRoom"
        @backToHome="onBackToHome"
        @addBotPlayer="handleAddBotPlayer"
      />
    </main>
  </div>
</template>
