/** 合并预设和自定义事项，并过滤已隐藏事项。 */
export type TodoId = number | string;
export type TodoItem = { id: TodoId; title: string };
export const defaultTodoTitles =
  `随意走走，慢慢散步|一起拍照|在咖啡馆坐一下午|去电影院看电影|窝在家里看电影|一起做饭|一起包饺子|一起做便当|出门吃一顿早餐|一起看夜景|一起去看海|去水族馆|去动物园|去游乐园|一起坐摩天轮|一起兜风|一起看日落|一起看星星|去野餐|一起赏花|一起看红叶|去看灯光秀|一起看烟花|一起穿浴衣|去夏日祭|一起泡温泉|计划一次旅行|来一次两天一夜的旅行|坐火车去远方|漫步陌生的小城|一起爬山|沿着湖边散步|一起骑自行车|一起打羽毛球|一起打保龄球|一起打台球|一起去唱歌|一起打游戏|一起玩桌游|完成一幅拼图|为对方挑选小礼物|为彼此挑一件衣服|给对方送一份小点心|留下一张小纸条|一起庆祝生日|庆祝一个小成就|一起过圣诞节|新年一起去祈福|一起抽一支签|写下心愿|一起做蛋糕|一起烤饼干|一起做章鱼烧|一起吃火锅|尝试一道新菜|一起吃拉面|一起吃寿司|一起吃烤肉|一路逛吃|一起摘草莓|分享一份冰淇淋|听听彼此喜欢的歌|做一份共同歌单|一起唱一首歌|去看一场演出|去美术馆|去博物馆|一起逛书店|交换推荐的书|给对方画一幅画|体验一次陶艺|一起做小饰品|把喜欢的照片洗出来|做一本回忆相册|一起拍大头贴|摆同样的姿势拍照|重访有回忆的地方|聊聊第一次出门玩的那天|分享小时候的故事|聊聊彼此的梦想|说出对方的一个优点|认真说一声谢谢|放下手机，好好聊天|一起享受雨天|一起看日出|发现新的散步路线|找到一个秘密小天地|养一株小植物|一起布置房间|一起打扫|一起逛超市|用喜欢的马克杯喝茶|在家开一间小咖啡馆|一起度过无所事事的一天|给对方一个小惊喜|做一个时间胶囊|计划下个季节的出行|列一份想去的地方清单|回顾两个人的回忆|再次一起开怀大笑`.split(
    '|',
  );
export function isCustomTodoId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^custom-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      value,
    )
  );
}
export function getTodoItems(data: Record<string, any>): TodoItem[] {
  const defaults = defaultTodoTitles.map((title, id) => ({ id, title }));
  const custom = Object.entries(data)
    .filter(
      ([key, value]) =>
        key.startsWith('todo-item:') &&
        isCustomTodoId(value?.id) &&
        key === 'todo-item:' + value.id &&
        typeof value.title === 'string' &&
        value.title.trim(),
    )
    .map(([, value]) => ({
      id: value.id as string,
      title: value.title as string,
      createdAt: value.createdAt as string,
    }))
    .sort(
      (a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '') ||
        a.id.localeCompare(b.id),
    );
  return [
    ...custom.map(({ id, title }) => ({ id, title })),
    ...defaults,
  ].filter((item) => !data['todo-hidden:' + item.id]);
}
