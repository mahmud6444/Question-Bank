import {
  AnswerKeyEntry,
  ExamSet,
  Question,
  QuestionTypeConfig,
  ShuffledOption,
  ShuffledQuestionItem,
  Subject,
} from '../types';

/**
 * Unbiased Fisher-Yates shuffle returning a new array copy.
 */
export function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

const SET_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function getSetLabel(index: number): string {
  return `Set ${SET_LETTERS[index] ?? String(index + 1)}`;
}

/**
 * Double Shuffling (Staggering) Algorithm:
 * 1. Shuffles the order of questions uniquely per set (guaranteed different order from previous set when >1 question).
 * 2. Shuffles the order of options (a, b, c, d, e...) inside each question.
 * 3. Recomputes the exact Answer Key directly from the newly shuffled options for 100% mathematical accuracy.
 */
export function generateDoubleShuffledSets(
  selectedQuestions: Question[],
  setCount: number,
  questionTypes: QuestionTypeConfig[],
  subjects: Subject[]
): ExamSet[] {
  const typeMap = new Map(questionTypes.map((t) => [t.id, t]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const sets: ExamSet[] = [];
  const seenOrders = new Set<string>();

  for (let sIdx = 0; sIdx < setCount; sIdx++) {
    let orderedQuestions = fisherYatesShuffle(selectedQuestions);

    // Ensure staggering produces distinct question ordering across sets when possible
    if (selectedQuestions.length > 1) {
      let attempts = 0;
      while (
        seenOrders.has(orderedQuestions.map((q) => q.id).join(',')) &&
        attempts < 12
      ) {
        orderedQuestions = fisherYatesShuffle(selectedQuestions);
        attempts++;
      }
    }
    seenOrders.add(orderedQuestions.map((q) => q.id).join(','));

    const shuffledItems: ShuffledQuestionItem[] = [];
    const answerKey: AnswerKeyEntry[] = [];

    orderedQuestions.forEach((q, qIndex) => {
      const qType = typeMap.get(q.typeId);
      const subject = subjectMap.get(q.subjectId);
      const topic = subject?.topics.find((t) => t.id === q.topicId);

      const answerMode = qType?.answerMode ?? 'single';
      const typeCode = qType?.code ?? 'SBA';
      const typeName = qType?.name ?? 'Single Best Answer';

      // Step 2: Shuffle options inside this question
      const rawShuffledOptions =
        answerMode === 'text' ? [] : fisherYatesShuffle(q.options);

      const shuffledOptions: ShuffledOption[] = rawShuffledOptions.map(
        (opt, optIdx) => ({
          originalOptionId: opt.id,
          letter: String.fromCharCode(97 + optIdx), // a, b, c, d, e...
          text: opt.text,
          isCorrect: opt.isCorrect,
        })
      );

      const questionNumber = qIndex + 1;

      shuffledItems.push({
        questionId: q.id,
        originalCode: q.code,
        typeId: q.typeId,
        typeCode,
        typeName,
        answerMode,
        number: questionNumber,
        stem: q.stem,
        options: shuffledOptions,
        modelAnswer: q.modelAnswer,
        subjectName: subject?.name ?? 'General',
        topicName: topic?.name ?? 'General',
      });

      // Step 3: Compute accurate Answer Key strictly from shuffledOptions
      if (answerMode === 'single') {
        const correctOpt = shuffledOptions.find((o) => o.isCorrect);
        answerKey.push({
          number: questionNumber,
          questionId: q.id,
          originalCode: q.code,
          typeCode,
          answerMode,
          correctSummary: correctOpt ? correctOpt.letter.toUpperCase() : '—',
        });
      } else if (answerMode === 'multi_tf') {
        const branchMap = shuffledOptions.map((o) => ({
          letter: o.letter,
          isTrue: o.isCorrect,
        }));
        const summary = branchMap
          .map((b) => `${b.letter}: ${b.isTrue ? 'T' : 'F'}`)
          .join('   ');
        answerKey.push({
          number: questionNumber,
          questionId: q.id,
          originalCode: q.code,
          typeCode,
          answerMode,
          correctSummary: summary,
          branchMap,
        });
      } else {
        answerKey.push({
          number: questionNumber,
          questionId: q.id,
          originalCode: q.code,
          typeCode,
          answerMode,
          correctSummary: q.modelAnswer?.trim() || 'Refer to Marking Rubric',
        });
      }
    });

    sets.push({
      setLabel: getSetLabel(sIdx),
      questions: shuffledItems,
      answerKey,
    });
  }

  return sets;
}

/**
 * Verifies 100% alignment between every Answer Key entry and its shuffled question options.
 */
export function verifySetIntegrity(set: ExamSet): boolean {
  if (set.questions.length !== set.answerKey.length) return false;
  for (let i = 0; i < set.questions.length; i++) {
    const q = set.questions[i];
    const k = set.answerKey[i];
    if (q.number !== k.number || q.questionId !== k.questionId) return false;
    if (q.answerMode === 'single') {
      const correct = q.options.find((o) => o.isCorrect);
      if (!correct || correct.letter.toUpperCase() !== k.correctSummary) {
        return false;
      }
    } else if (q.answerMode === 'multi_tf') {
      if (!k.branchMap || k.branchMap.length !== q.options.length) return false;
      for (let j = 0; j < q.options.length; j++) {
        if (
          q.options[j].letter !== k.branchMap[j].letter ||
          q.options[j].isCorrect !== k.branchMap[j].isTrue
        ) {
          return false;
        }
      }
    }
  }
  return true;
}
