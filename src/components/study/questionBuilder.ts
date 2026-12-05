/**
 * 根据后端真实 MaterialDetail（段落 + 知识点 + 原文引文）确定性构造溯源练习题
 * 全链路严格采用 0-based paragraphIndex，仅 UI 展示层渲染 §(paragraphIndex + 1)
 */

import type { MaterialDetail, MaterialParagraphItem } from '../../api/materials';
import type { KnowledgePointItem } from '../../api/knowledge';

export interface StudyQuestionItem {
  id: number;
  backendKnowledgeId: number;
  materialId: number;
  type: 'choice';
  knowledgeId: string;
  knowledgeTitle: string;
  keywords: string[];
  title: string;
  options: string[];
  correctOption: number;
  /** 0-based 原文段落序号 */
  paragraphIndex: number;
  quote: string;
  confidence: number;
  explanation: string;
  masteryScore: number;
  mastered: boolean;
}

const FALLBACK_DISTRACTORS = [
  '该概念仅适用于静态常量定义场景，在对象动态扩展或运行时多态中不生效。',
  '其核心目标是强耦合所有调用方与具体实现类，避免引入任何抽象接口层。',
  '该命题仅在单一封闭边界条件下偶然成立，与原文推导及核心定义相反。',
];

function cleanSnippet(raw?: string | null, maxLen = 78): string {
  if (!raw) return '';
  const compact = raw
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!compact) return '';
  if (compact.length <= maxLen) return compact;
  return `${compact.slice(0, maxLen).trim()}…`;
}

function pickBestStatement(kp: KnowledgePointItem, paraMap: Map<number, MaterialParagraphItem>): string {
  const fromQuote = cleanSnippet(kp.sourceQuote, 82);
  if (fromQuote.length >= 10) return fromQuote;

  const fromContent = cleanSnippet(kp.content, 82);
  if (fromContent.length >= 10) return fromContent;

  const para = kp.paragraphIndex !== null && kp.paragraphIndex !== undefined
    ? paraMap.get(kp.paragraphIndex)
    : undefined;
  const fromPara = cleanSnippet(para?.content, 82);
  if (fromPara.length >= 10) return fromPara;

  return `掌握「${kp.name}」在讲义第 §${(kp.paragraphIndex ?? 0) + 1} 段中的核心定义与适用原则。`;
}

export function buildQuestionsFromMaterial(
  detail: MaterialDetail,
  weakOnly = false
): StudyQuestionItem[] {
  const paraMap = new Map<number, MaterialParagraphItem>();
  for (const p of detail.paragraphs || []) {
    paraMap.set(p.paragraphIndex, p);
  }

  const allPoints = detail.knowledgePoints || [];
  const targetPoints = weakOnly
    ? allPoints.filter((kp) => Number(kp.masteryScore ?? 0) < 80)
    : allPoints;

  const statementPool = allPoints.map((kp) => ({
    id: kp.id,
    name: kp.name,
    statement: pickBestStatement(kp, paraMap),
  }));

  const optionLabels = ['A', 'B', 'C', 'D'];

  return targetPoints.map((kp, idx) => {
    const pIdx = kp.paragraphIndex !== null && kp.paragraphIndex !== undefined && kp.paragraphIndex >= 0
      ? kp.paragraphIndex
      : 0;
    const correctText = pickBestStatement(kp, paraMap);

    // 从同份资料其他知识点中确定性挑选 3 条干扰项（避免重复）
    const distractors: string[] = [];
    const seen = new Set<string>([correctText]);

    if (statementPool.length > 1) {
      const stride = Math.max(1, Math.floor(statementPool.length / 4));
      for (let step = 1; step <= statementPool.length && distractors.length < 3; step++) {
        const candidate = statementPool[(idx + step * stride) % statementPool.length];
        if (candidate.id !== kp.id && !seen.has(candidate.statement)) {
          seen.add(candidate.statement);
          distractors.push(candidate.statement);
        }
      }
    }

    for (const fb of FALLBACK_DISTRACTORS) {
      if (distractors.length >= 3) break;
      if (!seen.has(fb)) {
        seen.add(fb);
        distractors.push(fb);
      }
    }

    // 确定性打乱正确选项位置（基于 kp.id 分布在 A/B/C/D）
    const correctSlot = Math.abs(kp.id + idx) % 4;
    const rawOptions: string[] = [];
    let dPtr = 0;
    for (let slot = 0; slot < 4; slot++) {
      if (slot === correctSlot) {
        rawOptions.push(correctText);
      } else {
        rawOptions.push(distractors[dPtr++] || FALLBACK_DISTRACTORS[0]);
      }
    }

    const formattedOptions = rawOptions.map((text, i) => `${optionLabels[i]}. ${text}`);
    const kwHint = kp.keywords && kp.keywords.length > 0
      ? `（关联关键词：${kp.keywords.slice(0, 4).join(' / ')}）`
      : '';
    const quoteText = kp.sourceQuote?.trim() || correctText;
    const detailText = kp.content?.trim() || quoteText;

    return {
      id: kp.id,
      backendKnowledgeId: kp.id,
      materialId: detail.id,
      type: 'choice',
      knowledgeId: `kp-${kp.id}`,
      knowledgeTitle: kp.name,
      keywords: kp.keywords || [],
      title: `依据讲义原文，关于核心考点「${kp.name}」的准确阐述是哪一项？${kwHint}`,
      options: formattedOptions,
      correctOption: correctSlot,
      paragraphIndex: pIdx,
      quote: quoteText,
      confidence: 98,
      explanation: `依据《${detail.title.replace(/[《》]/g, '')}》第 §${pIdx + 1} 段原文推导：${detailText}`,
      masteryScore: Number(kp.masteryScore ?? 0),
      mastered: Boolean(kp.mastered || Number(kp.masteryScore ?? 0) >= 80),
    };
  });
}
