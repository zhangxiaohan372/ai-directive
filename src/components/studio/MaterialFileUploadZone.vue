<script setup lang="ts">
import { ref } from 'vue';
import {
  UploadCloud,
  FileText,
  FileCheck2,
  CheckCircle2,
  X,
  RotateCcw,
  AlertCircle,
  FileUp,
} from 'lucide-vue-next';
import mammoth from 'mammoth';
import { sound } from '../../utils/audio';

export interface FileLoadedPayload {
  fileName: string;
  title: string;
  content: string;
  fileSize: number;
  fileType: string;
}

const emit = defineEmits<{
  (e: 'fileLoaded', payload: FileLoadedPayload): void;
  (e: 'fileCleared'): void;
}>();

const fileInputRef = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);
const isParsing = ref(false);
const activeFile = ref<{
  name: string;
  size: string;
  charCount: number;
  extension: string;
} | null>(null);
const parseError = ref<string | null>(null);

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const triggerSelectFile = () => {
  sound.playPaperRustle();
  fileInputRef.value?.click();
};

const parseFile = async (file: File) => {
  parseError.value = null;
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  const rawBaseName = file.name.replace(/\.[^/.]+$/, '').trim();
  const formattedTitle = rawBaseName.startsWith('《') ? rawBaseName : `《${rawBaseName}》`;

  if (file.size > 20 * 1024 * 1024) {
    parseError.value = '文件体积超过 20MB 上限，请上传精炼版文献讲义手稿。';
    sound.playHeartbeatTick();
    return;
  }

  isParsing.value = true;
  sound.playPaperRustle();

  try {
    let extractedText = '';

    if (extension === 'docx') {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      extractedText = result.value || '';
      if (!extractedText.trim()) {
        throw new Error('未在 Word 手稿中提取到有效文本段落');
      }
    } else if (['txt', 'md', 'markdown', 'json'].includes(extension)) {
      extractedText = await file.text();
    } else if (extension === 'pdf') {
      const rawText = await file.text();
      const readableStrings = rawText.match(/[a-zA-Z0-9\u4e00-\u9fa5\s\.,;:!?'"§#\(\)\[\]\{\}\-\=\+\/\\<>]{15,}/g);
      if (readableStrings && readableStrings.length > 0) {
        extractedText = readableStrings.join('\n\n');
      } else {
        throw new Error('该 PDF 文档为纯扫描位图图像，未检测到嵌入式文本流。建议导出为 Markdown 或纯文本文件上传。');
      }
    } else {
      extractedText = await file.text();
    }

    const cleanText = extractedText
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!cleanText) {
      throw new Error('文献手稿内容为空，请核实上传文件。');
    }

    activeFile.value = {
      name: file.name,
      size: formatBytes(file.size),
      charCount: cleanText.length,
      extension: extension.toUpperCase(),
    };

    sound.playClueFound();

    emit('fileLoaded', {
      fileName: file.name,
      title: formattedTitle,
      content: cleanText,
      fileSize: file.size,
      fileType: extension,
    });
  } catch (err: any) {
    parseError.value = err?.message || '文献文件解析失败，请检查文件编码或格式。';
    sound.playHeartbeatTick();
  } finally {
    isParsing.value = false;
  }
};

const handleFileInputChange = (e: Event) => {
  const target = e.target as HTMLInputElement;
  const file = target.files?.[0];
  if (file) {
    parseFile(file);
  }
  if (target) target.value = '';
};

const handleDragDrop = (e: DragEvent) => {
  isDragging.value = false;
  const file = e.dataTransfer?.files?.[0];
  if (file) {
    parseFile(file);
  }
};

const clearCurrentFile = () => {
  sound.playPaperRustle();
  activeFile.value = null;
  parseError.value = null;
  emit('fileCleared');
};
</script>

<template>
  <div class="w-full font-serif select-none">
    <!-- 隐藏式文件选择输入框 -->
    <input
      ref="fileInputRef"
      type="file"
      accept=".txt,.md,.markdown,.json,.docx,.pdf"
      class="hidden"
      @change="handleFileInputChange"
    />

    <!-- 状态 1: 未上传状态 / 典雅牛皮纸手稿放置台 (温润大圆角，告别死硬直框) -->
    <div
      v-if="!activeFile && !isParsing"
      class="group relative border border-dashed rounded-2xl p-6 transition-all duration-300 cursor-pointer text-center"
      :class="[
        isDragging
          ? 'border-theme-accent bg-theme-accent/10 scale-[1.01] shadow-md'
          : 'border-theme-accent/30 bg-theme-surface/50 hover:border-theme-accent/60 hover:bg-theme-surface/80 shadow-2xs'
      ]"
      @click="triggerSelectFile"
      @dragover.prevent="isDragging = true"
      @dragleave.prevent="isDragging = false"
      @drop.prevent="handleDragDrop"
    >
      <div class="flex flex-col items-center justify-center space-y-3 py-1">
        <div
          class="w-12 h-12 rounded-full border border-theme-border/80 flex items-center justify-center bg-theme-card shadow-xs group-hover:scale-105 transition-transform"
        >
          <UploadCloud class="w-6 h-6 text-theme-accent" />
        </div>

        <div class="space-y-1">
          <p class="font-bold text-xs sm:text-sm text-theme-ink tracking-wide">
            点击浏览，或直接拖拽本地讲义文献至此
          </p>
          <p class="text-[11px] text-theme-muted font-sans">
            支持 Markdown (.md)、纯文本 (.txt)、Word (.docx)、PDF (.pdf)、JSON 等格式，上限 20MB
          </p>
        </div>

        <button
          type="button"
          class="mt-1 px-4 py-1.5 rounded-full border border-theme-accent/40 bg-theme-accent/10 text-theme-accent hover:bg-theme-accent hover:text-white transition-all text-xs font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
          @click.stop="triggerSelectFile"
        >
          <FileUp class="w-3.5 h-3.5" />
          <span>选择讲义文献</span>
        </button>
      </div>
    </div>

    <!-- 状态 2: 正在解析读取中 -->
    <div
      v-else-if="isParsing"
      class="border border-dashed border-theme-accent/60 rounded-2xl p-6 bg-theme-accent/5 flex flex-col items-center justify-center space-y-3 text-center"
    >
      <div class="w-8 h-8 rounded-full border-2 border-theme-accent border-t-transparent animate-spin" />
      <span class="text-xs font-serif font-bold text-theme-accent tracking-wide">
        正在解析手稿文本与段落结构...
      </span>
    </div>

    <!-- 状态 3: 文件已解析收录完成展示卡片 (温润圆角，细腻信息条) -->
    <div
      v-else-if="activeFile"
      class="p-4 rounded-2xl border border-theme-border/80 bg-theme-card-subtle/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs"
    >
      <div class="flex items-center gap-3 min-w-0">
        <div
          class="w-10 h-10 rounded-xl border border-theme-border flex items-center justify-center bg-theme-surface shrink-0 shadow-2xs text-theme-accent"
        >
          <FileCheck2 class="w-5 h-5" />
        </div>

        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <h5 class="text-xs font-bold text-theme-ink truncate font-serif">
              {{ activeFile.name }}
            </h5>
            <span
              class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-theme-accent/15 text-theme-accent border border-theme-accent/30"
            >
              {{ activeFile.extension }}
            </span>
          </div>

          <div class="flex items-center gap-3 text-[11px] text-theme-muted font-sans mt-0.5">
            <span>大小: {{ activeFile.size }}</span>
            <span>·</span>
            <span>已读取: {{ activeFile.charCount }} 字</span>
            <span>·</span>
            <span class="inline-flex items-center gap-0.5 text-theme-success font-bold">
              <CheckCircle2 class="w-3 h-3" />
              <span>解析就绪</span>
            </span>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
        <button
          type="button"
          class="px-3 py-1 rounded-full text-xs font-serif border border-theme-border hover:border-theme-accent text-theme-muted hover:text-theme-ink transition-colors flex items-center gap-1 cursor-pointer bg-theme-card shadow-2xs"
          title="更换其他文件"
          @click="triggerSelectFile"
        >
          <RotateCcw class="w-3 h-3 text-theme-muted" />
          <span>换手稿</span>
        </button>

        <button
          type="button"
          class="px-2.5 py-1 rounded-full text-xs font-serif border border-theme-border hover:border-red-500/60 text-theme-muted hover:text-red-500 transition-colors flex items-center gap-1 cursor-pointer bg-theme-card shadow-2xs"
          title="移除当前文件"
          @click="clearCurrentFile"
        >
          <X class="w-3 h-3" />
          <span>清除</span>
        </button>
      </div>
    </div>

    <!-- 错误反馈栏 -->
    <div
      v-if="parseError"
      class="mt-2.5 p-3 rounded-xl border border-red-400/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs flex items-center gap-2 font-serif"
    >
      <AlertCircle class="w-4 h-4 shrink-0" />
      <span class="flex-1">{{ parseError }}</span>
      <button
        type="button"
        class="text-red-400 hover:text-red-600 cursor-pointer"
        @click="parseError = null"
      >
        <X class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</template>
