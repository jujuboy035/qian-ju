/** 定义打卡使用的心情及输入校验。 */
export const moods = [
  { id: 'happy', emoji: '😊', label: '开心' },
  { id: 'excited', emoji: '🥳', label: '兴奋' },
  { id: 'loved', emoji: '🥰', label: '甜蜜' },
  { id: 'calm', emoji: '😌', label: '平静' },
  { id: 'tired', emoji: '😴', label: '疲惫' },
  { id: 'sad', emoji: '🥺', label: '低落' },
  { id: 'worried', emoji: '😟', label: '焦虑' },
  { id: 'angry', emoji: '😤', label: '生气' },
] as const;
export function isMood(value: unknown): value is string {
  return typeof value === 'string' && moods.some((m) => m.id === value);
}
export function getMood(value: unknown) {
  return moods.find((m) => m.id === value);
}
