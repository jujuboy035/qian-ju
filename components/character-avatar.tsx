/** 公共源码版使用原仓库的熊兔插画，各账号分别显示一个角色。 */
export default function CharacterAvatar({
  name,
  className = '',
}: {
  name: string;
  className?: string;
}) {
  const boy = name === 'AccountA';
  return (
    <svg
      className={'character-avatar ' + className}
      viewBox={boy ? '52 38 108 108' : '153 12 112 112'}
      role="img"
      aria-label={name + '的头像'}
      focusable="false"
    >
      <image href="/images/couple.svg" x="0" y="0" width="320" height="190" />
    </svg>
  );
}
