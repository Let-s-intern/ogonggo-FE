/** 낱말 뒤에 받침에 맞는 조사를 붙인다. `withParticle('공모전', '을', '를')` → `공모전을`. */
export function withParticle(noun: string, withFinal: string, withoutFinal: string): string {
  const code = noun.charCodeAt(noun.length - 1) - 0xac00;
  return `${noun}${code >= 0 && code % 28 > 0 ? withFinal : withoutFinal}`;
}
