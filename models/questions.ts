/** 生成双人问答的可见视图，保留公开前的答案权限规则。 */
import { checkinNames, type CheckinName } from './checkins';

const legacyQuestions = [
  { id: 'small-happiness', text: '最近，有什么让你感到开心的小事？' },
  { id: 'next-trip', text: '下次想和对方一起去哪里？' },
  { id: 'first-impression', text: '第一次见面时，你对对方的印象是什么？' },
  { id: 'good-memory', text: '一起度过的时光里，你会忽然想起哪个画面？' },
  { id: 'day-off', text: '没有安排的休息日，你想怎么度过？' },
  { id: 'food', text: '现在最想和对方一起吃什么？' },
  { id: 'music', text: '最近常听哪首歌？为什么喜欢它？' },
  { id: 'try-something', text: '今年想尝试什么新鲜事？' },
  { id: 'kindness', text: '对方做什么会让你感到开心？' },
  { id: 'ask-you', text: '你一直想问对方什么问题？' },
  { id: 'your-side', text: '你最欣赏对方的哪一点？' },
  { id: 'next-time', text: '下次见面，你想聊些什么？' },
] as const;
export type QuestionItem = { id: string; text: string };
export const questions: QuestionItem[] = [
  { id: 'v2-values', text: '和一个人慢慢熟悉时，你最看重什么？' },
  { id: 'v2-recharge', text: '疲惫的时候，你更想独处，还是有人听你说说话？' },
  { id: 'v2-friendship', text: '和什么样的人相处，会让你觉得自在？' },
  { id: 'v2-pace', text: '你喜欢经常联系，还是按各自的节奏交流？' },
  {
    id: 'v2-misunderstood',
    text: '别人对你的第一印象，和真实的你有什么不同？',
  },
  { id: 'v2-proud', text: '回头看，有什么事让你觉得自己真的很努力？' },
  { id: 'v2-childhood', text: '小时候，你曾经对什么特别着迷？' },
  { id: 'v2-comfort', text: '心情低落时，什么话或举动最能安慰你？' },
  { id: 'v2-little-joy', text: '平凡的日子里，哪些瞬间会让你觉得幸福？' },
  {
    id: 'v2-boundaries',
    text: '即使关系很好，你也希望保留哪些个人时间或习惯？',
  },
  { id: 'v2-future', text: '对未来的生活，你最想守住的是什么？' },
  { id: 'v2-courage', text: '有什么事你一直想做，却还没有迈出第一步？' },
  { id: 'v2-understand', text: '关于你自己，有什么希望对方能更理解一点？' },
  { id: 'v2-weekend', text: '如果可以自由安排，理想的休息日会怎么度过？' },
  { id: 'v2-care', text: '什么不经意的小关心，会让你心里一暖？' },
  { id: 'v2-difference', text: '意见不同时，你希望怎样沟通？' },
  { id: 'v2-memory', text: '有没有一件难忘的事，影响了现在的你？' },
  { id: 'v2-curiosity', text: '对于对方，你还想了解怎样的一面？' },
];
export type QuestionAnswer = {
  name: CheckinName;
  answer: string;
  createdAt: string;
};
export function answerKey(id: string, name: CheckinName) {
  return 'question-answer:' + id + ':' + checkinNames.indexOf(name);
}
export function getQuestionItems(records: Record<string, any>): QuestionItem[] {
  const custom = Object.entries(records)
    .filter(
      ([key, v]) =>
        key === 'question-item:' + v?.id &&
        /^custom-[a-f0-9-]{36}$/.test(v?.id) &&
        typeof v?.text === 'string',
    )
    .map(([, v]) => v)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .map((v) => ({ id: v.id, text: v.text }));
  // Keep the exact original prompt for any older question that has an answer.
  const previous = legacyQuestions.filter((q) =>
    checkinNames.some((name) => records[answerKey(q.id, name)]),
  );
  return [...custom, ...questions, ...previous];
}
export function questionViews(
  records: Record<string, any>,
  viewer: CheckinName,
) {
  return getQuestionItems(records).map((q) => {
    const answers = checkinNames.map(
      (name) => records[answerKey(q.id, name)] as QuestionAnswer | undefined,
    );
    const unlocked = answers.every(
      (a) => typeof a?.answer === 'string' && a.answer.trim().length > 0,
    );
    const times = answers
      .map((a) =>
        typeof a?.createdAt === 'string' &&
        !Number.isNaN(Date.parse(a.createdAt))
          ? a.createdAt
          : null,
      )
      .filter((v): v is string => !!v)
      .sort();
    return {
      ...q,
      unlocked,
      answeredCount: answers.filter(Boolean).length,
      lastAnsweredAt: times.at(-1) || null,
      completedAt: unlocked && times.length === 2 ? times[1] : null,
      ownAnswer: answers.find((a) => a?.name === viewer)?.answer ?? null,
      answers: unlocked
        ? answers.map((a) => ({ name: a!.name, answer: a!.answer }))
        : [],
    };
  });
}
export type QuestionView = ReturnType<typeof questionViews>[number];
