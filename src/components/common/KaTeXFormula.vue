<script setup lang="ts">
import { computed } from 'vue';
import katex from 'katex';

interface Props {
  content?: string;
  math?: string;
  displayMode?: boolean;
  /** 可选：需要高亮标注的原文溯源引文片段 */
  highlightQuote?: string;
  /** 是否保留段落换行与基础 Markdown 强调（适合计算机课程讲义） */
  richText?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  content: '',
  math: '',
  displayMode: false,
  highlightQuote: '',
  richText: false,
});

/**
 * 智能纠正数学表达式中容易混淆的 OCR/排版错误（如英文字母 o/O 被误作为数字 0）
 */
function sanitizeMathExpression(expr: string): string {
  return expr
    .replace(/(?<=[<>=+\-*/])\s*[oO]\b/g, ' 0')
    .replace(/\b[oO]\s*(?=[<>=+\-*/])/g, '0 ')
    .replace(/(?<=[<>=])\s*[oO](?=[<>=])/g, '0');
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 将含有 $...$ / $$...$$ 的文本安全转换为 HTML（兼容 Java 泛型如 List<String> 与引文高亮）
 */
const renderedHtml = computed(() => {
  if (props.math) {
    try {
      const cleanExpr = sanitizeMathExpression(props.math);
      return katex.renderToString(cleanExpr, {
        displayMode: props.displayMode,
        throwOnError: false,
      });
    } catch {
      return escapeHtml(props.math);
    }
  }

  if (!props.content) return '';

  const mathBlocks: string[] = [];
  const makePlaceholder = (html: string): string => {
    const idx = mathBlocks.length;
    mathBlocks.push(html);
    return `__KATEX_TOKEN_${idx}__`;
  };

  // 1. 提取 $$...$$ 块级数学公式
  let working = props.content.replace(/\$\$([\s\S]+?)\$\$/g, (_, mathExpr) => {
    try {
      const cleanExpr = sanitizeMathExpression(mathExpr.trim());
      return makePlaceholder(
        katex.renderToString(cleanExpr, {
          displayMode: true,
          throwOnError: false,
        })
      );
    } catch {
      return escapeHtml(`$$${mathExpr}$$`);
    }
  });

  // 2. 提取 $...$ 行内数学公式（避免误伤纯货币符号或代码里的单 $）
  working = working.replace(/\$([^\$\n]{1,180}?)\$/g, (full, mathExpr) => {
    const trimmed = String(mathExpr || '').trim();
    if (!trimmed) return full;
    try {
      const cleanExpr = sanitizeMathExpression(trimmed);
      return makePlaceholder(
        katex.renderToString(cleanExpr, {
          displayMode: false,
          throwOnError: false,
        })
      );
    } catch {
      return escapeHtml(full);
    }
  });

  // 3. 安全转义普通文本中的 HTML 字符（防止 Java/C++ 泛型 <T> 被浏览器吞掉）
  let html = escapeHtml(working);

  // 4. 轻量 Markdown 排版增强（行内代码、加粗、换行）
  if (props.richText) {
    html = html
      .replace(
        /`([^`\n]+?)`/g,
        '<code class="px-1 py-0.2 bg-theme-surface border border-theme-border/60 font-mono text-[0.92em] text-theme-ink">$1</code>'
      )
      .replace(/\*\*([^\*\n]+?)\*\*/g, '<strong class="font-bold text-theme-ink">$1</strong>')
      .replace(/\n/g, '<br />');
  }

  // 5. 高亮匹配到的原文溯源引文片段
  const cleanQuote = props.highlightQuote?.trim();
  if (cleanQuote && cleanQuote.length >= 4) {
    const escapedQuote = escapeHtml(cleanQuote);
    if (html.includes(escapedQuote)) {
      const re = new RegExp(escapeRegExp(escapedQuote), 'g');
      html = html.replace(
        re,
        '<mark class="bg-theme-accent/25 text-theme-ink px-0.5 border-b border-theme-accent font-semibold">$&</mark>'
      );
    } else {
      // 尝试取引文核心前段子句进行定位高亮
      const coreSegment = cleanQuote
        .split(/[。！？；\n]/)
        .map((s) => s.trim())
        .find((s) => s.length >= 6);
      if (coreSegment) {
        const escapedCore = escapeHtml(coreSegment.slice(0, 40));
        if (html.includes(escapedCore)) {
          const re = new RegExp(escapeRegExp(escapedCore));
          html = html.replace(
            re,
            '<mark class="bg-theme-accent/25 text-theme-ink px-0.5 border-b border-theme-accent font-semibold">$&</mark>'
          );
        }
      }
    }
  }

  // 6. 回填 KaTeX 渲染片段
  html = html.replace(/__KATEX_TOKEN_(\d+)__/g, (_, idxStr) => mathBlocks[Number(idxStr)] || '');

  return html;
});
</script>

<template>
  <span
    class="katex-rendered-wrapper inline font-serif"
    v-html="renderedHtml"
  />
</template>

<style>
.katex-rendered-wrapper .katex {
  font-size: 1.05em;
  text-rendering: geometricPrecision;
}
.katex-rendered-wrapper .katex-display {
  margin: 0.6em 0;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 0.2em 0;
}
</style>
