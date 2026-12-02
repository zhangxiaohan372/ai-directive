<script setup lang="ts">
import { computed } from 'vue';
import katex from 'katex';

interface Props {
  content?: string;
  math?: string;
  displayMode?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  content: '',
  math: '',
  displayMode: false,
});

/**
 * 智能纠正数学表达式中容易混淆的 OCR/排版错误（如英文字母 o/O 被误作为数字 0）
 * 例如: $a > o$ -> $a > 0$, $o < r < a$ -> $0 < r < a$, $x_n > r > o$ -> $x_n > r > 0$
 */
function sanitizeMathExpression(expr: string): string {
  return expr
    .replace(/(?<=[<>=+\-*/])\s*[oO]\b/g, ' 0')
    .replace(/\b[oO]\s*(?=[<>=+\-*/])/g, '0 ')
    .replace(/(?<=[<>=])\s*[oO](?=[<>=])/g, '0');
}

/**
 * 将含有 $...$ 或 $$...$$ 的文本转换为 KaTeX HTML
 */
const renderedHtml = computed(() => {
  // 如果直接传入了 math prop，直接单式渲染
  if (props.math) {
    try {
      const cleanExpr = sanitizeMathExpression(props.math);
      return katex.renderToString(cleanExpr, {
        displayMode: props.displayMode,
        throwOnError: false,
      });
    } catch {
      return props.math;
    }
  }

  if (!props.content) return '';

  const text = props.content;

  // 1. 先匹配并替换跨行的 $$...$$ 显示数学公式
  let processed = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, mathExpr) => {
    try {
      const cleanExpr = sanitizeMathExpression(mathExpr.trim());
      return katex.renderToString(cleanExpr, {
        displayMode: true,
        throwOnError: false,
      });
    } catch {
      return `$$${mathExpr}$$`;
    }
  });

  // 2. 再匹配单行 $...$ 行内数学公式
  processed = processed.replace(/\$([^\$\n]+?)\$/g, (_, mathExpr) => {
    try {
      const cleanExpr = sanitizeMathExpression(mathExpr.trim());
      return katex.renderToString(cleanExpr, {
        displayMode: false,
        throwOnError: false,
      });
    } catch {
      return `$${mathExpr}$`;
    }
  });

  return processed;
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
