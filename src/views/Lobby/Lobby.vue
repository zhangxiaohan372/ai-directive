<script setup lang="ts">
import { ref } from 'vue';
import type { Player } from '../../types/game';
import { Users, Plus, LogIn, Play, Bot, UserCheck, ArrowLeft, Copy, Check } from 'lucide-vue-next';

interface LobbyProps {
  roomId: string;
  roomCode: string;
  players: Player[];
  isHost?: boolean;
}

withDefaults(defineProps<LobbyProps>(), {
  isHost: true,
});

const emit = defineEmits<{
  (e: 'startGame'): void;
  (e: 'createRoom', hostName: string, includeBots: boolean): void;
  (e: 'joinRoom', roomCode: string, playerName: string): void;
  (e: 'backToHome'): void;
  (e: 'addBotPlayer'): void;
}>();

const activeTab = ref<'current' | 'create' | 'join'>('current');
const hostNameInput = ref('领读讲师 · 墨言');
const includeBotsCheck = ref(true);
const joinCodeInput = ref('');
const joinNameInput = ref('共研学友 · 晨读生');
const copied = ref(false);

const handleCopyCode = (code: string) => {
  navigator.clipboard?.writeText(code);
  copied.value = true;
  setTimeout(() => {
    copied.value = false;
  }, 2000);
};

const handleCreate = () => {
  emit('createRoom', hostNameInput.value, includeBotsCheck.value);
  activeTab.value = 'current';
};

const handleJoin = () => {
  if (joinCodeInput.value) {
    emit('joinRoom', joinCodeInput.value, joinNameInput.value);
    activeTab.value = 'current';
  }
};
</script>

<template>
  <div class="max-w-2xl w-full mx-auto px-4 py-8 font-serif">
    <!-- Top navigation -->
    <button
      type="button"
      @click="emit('backToHome')"
      class="flex items-center gap-1.5 text-xs font-semibold text-theme-muted hover:text-theme-ink transition mb-5 cursor-pointer"
    >
      <ArrowLeft class="w-4 h-4 text-theme-accent" />
      <span>返回资料库大厅</span>
    </button>

    <!-- Main card -->
    <div class="dossier-card-sheet font-serif">
      <!-- Header Tabs -->
      <header class="panel-dossier-header flex border-b border-theme-border p-1.5 gap-1">
        <button
          type="button"
          @click="activeTab = 'current'"
          class="lobby-tab-btn"
          :class="{ 'is-active': activeTab === 'current' }"
        >
          <Users class="w-4 h-4" />
          <span>共研讲堂座席</span>
        </button>
        <button
          type="button"
          @click="activeTab = 'create'"
          class="lobby-tab-btn"
          :class="{ 'is-active': activeTab === 'create' }"
        >
          <Plus class="w-4 h-4" />
          <span>开设研讨房间</span>
        </button>
        <button
          type="button"
          @click="activeTab = 'join'"
          class="lobby-tab-btn"
          :class="{ 'is-active': activeTab === 'join' }"
        >
          <LogIn class="w-4 h-4" />
          <span>输入口令加入讲堂</span>
        </button>
      </header>

      <!-- Tab 1: Current Room -->
      <div v-if="activeTab === 'current'" class="p-6 md:p-8 space-y-6">
        <!-- Room code banner -->
        <div class="p-4 rounded-none bg-theme-card-subtle border border-theme-border flex items-center justify-between">
          <div>
            <span class="text-xs font-bold text-theme-accent tracking-wider block font-serif">
              讲堂共研口令
            </span>
            <span class="text-2xl font-black text-theme-ink tracking-wider font-mono">
              {{ roomCode }}
            </span>
          </div>
          <button
            type="button"
            @click="handleCopyCode(roomCode)"
            class="btn-dossier-secondary px-3 py-1.5"
          >
            <Check v-if="copied" class="w-3.5 h-3.5 text-ok" />
            <Copy v-else class="w-3.5 h-3.5 text-theme-accent" />
            <span>{{ copied ? '已复制' : '复制口令' }}</span>
          </button>
        </div>

        <!-- Players list -->
        <div>
          <div class="flex items-center justify-between mb-3">
            <h4 class="text-xs font-extrabold text-theme-ink">
              当前入座研学者 ({{ players.length }}/4 人)
            </h4>
            <button
              v-if="players.length < 4"
              type="button"
              @click="emit('addBotPlayer')"
              class="text-xs font-semibold text-theme-accent hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Bot class="w-3.5 h-3.5" />
              <span>快速补充 AI 研读伴读</span>
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              v-for="p in players"
              :key="p.id"
              class="p-3.5 rounded-none border border-theme-border bg-theme-surface flex items-center justify-between shadow-xs"
            >
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-none bg-theme-card-subtle border border-theme-border flex items-center justify-center text-sm font-bold text-theme-accent">
                  {{ p.avatar }}
                </div>
                <div>
                  <div class="text-xs font-bold text-theme-ink flex items-center gap-1.5">
                    <span>{{ p.name }}</span>
                    <span v-if="p.isHost" class="text-[11px] px-1.5 py-0.5 rounded-none bg-theme-accent text-theme-on-accent font-bold font-serif">
                      主讲
                    </span>
                    <span v-if="p.isBot" class="text-[11px] px-1.5 py-0.5 rounded-none border border-theme-border text-theme-accent font-bold font-serif">
                      AI伴读
                    </span>
                  </div>
                  <div class="text-[11px] text-theme-muted mt-0.5">
                    {{ p.isBot ? '学术协作伴读' : '研读学员' }}
                  </div>
                </div>
              </div>

              <span class="text-[11px] px-2 py-0.5 rounded-none font-bold bg-ok-bg text-ok border border-ok/30 flex items-center gap-1">
                <UserCheck class="w-3 h-3" />
                <span>已就绪</span>
              </span>
            </div>
          </div>
        </div>

        <!-- Launch button -->
        <footer class="pt-4 border-t border-dashed border-theme-border flex items-center justify-between gap-3">
          <span class="text-xs text-theme-muted">
            支持 2~4 名研学者开课，全员已就绪
          </span>

          <button
            type="button"
            @click="emit('startGame')"
            class="btn-dossier-primary px-7 py-2.5 text-sm gap-2"
          >
            <span>开启讲义共研研习</span>
            <Play class="w-4 h-4 fill-current" />
          </button>
        </footer>
      </div>

      <!-- Tab 2: Create Room -->
      <div v-if="activeTab === 'create'" class="p-6 md:p-8 space-y-5">
        <div>
          <label class="text-xs font-bold text-theme-ink block mb-1.5">
            你的研学昵称
          </label>
          <input
            type="text"
            v-model="hostNameInput"
            class="w-full text-xs p-2.5 rounded-none border border-theme-border bg-theme-surface text-theme-ink focus:outline-none focus:border-theme-accent"
          />
        </div>

        <label class="flex items-center gap-2.5 text-xs text-theme-secondary cursor-pointer">
          <input
            type="checkbox"
            v-model="includeBotsCheck"
            class="rounded-none accent-theme-accent"
          />
          <span>自动补充 2 名模拟学友（伴读生·林岚、推导学友·阿强）以供测试</span>
        </label>

        <button
          type="button"
          @click="handleCreate"
          class="btn-dossier-primary w-full py-3"
        >
          创建并开设研学讲堂
        </button>
      </div>

      <!-- Tab 3: Join Room -->
      <div v-if="activeTab === 'join'" class="p-6 md:p-8 space-y-5">
        <div>
          <label class="text-xs font-bold text-theme-ink block mb-1.5">
            讲堂口令代码
          </label>
          <input
            type="text"
            :value="joinCodeInput"
            @input="joinCodeInput = (($event.target as HTMLInputElement).value || '').toUpperCase()"
            placeholder="例如: MIST"
            class="w-full text-sm font-mono font-bold p-2.5 rounded-none border border-theme-border bg-theme-surface text-theme-ink focus:outline-none focus:border-theme-accent tracking-wider"
          />
        </div>

        <div>
          <label class="text-xs font-bold text-theme-ink block mb-1.5">你的昵称</label>
          <input
            type="text"
            v-model="joinNameInput"
            class="w-full text-xs p-2.5 rounded-none border border-theme-border bg-theme-surface text-theme-ink focus:outline-none focus:border-theme-accent"
          />
        </div>

        <button
          type="button"
          @click="handleJoin"
          :disabled="!joinCodeInput.trim()"
          class="btn-dossier-primary w-full py-3"
        >
          加入指定研学讲堂
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
@reference "../../index.css";

.lobby-tab-btn {
  @apply flex-1 py-2.5 rounded-none text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer text-theme-secondary hover:text-theme-ink hover:bg-theme-surface/60;
}

.lobby-tab-btn.is-active {
  @apply bg-theme-accent text-theme-on-accent shadow-xs;
}
</style>
