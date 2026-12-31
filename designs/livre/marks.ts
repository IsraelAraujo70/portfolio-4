import type { Destination } from "../shared/pingo";

export function symbol(contents: string, size = 48) {
  return `<svg aria-hidden="true" viewBox="0 0 ${size} ${size}" fill="currentColor">${contents}</svg>`;
}
export const pointer = "M1 1 9 39 16 26 25 40 31 36 22 23 37 22Z";
export const pair = symbol(
  `<path d="${pointer}" transform="translate(12 1) scale(.88)"/><path d="${pointer}" transform="translate(0 10) scale(.88)" class="orange" stroke="var(--ground)" stroke-width="2"/>`,
);
export const arrow = (angle = 0) =>
  symbol(
    `<path d="M4 12h16m-7-7 7 7-7 7" transform="rotate(${angle} 12 12)" fill="none" stroke="currentColor" stroke-width="1.65"/>`,
    24,
  );
const repeat = (count: number, f: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => f(i)).join("");
export function mark(id: Destination) {
  switch (id) {
    case "refund":
      return symbol(
        '<path d="M0 42 20 5h8L8 42Zm13 0 17.5-32L48 42h-9l-8.5-16L22 42Z"/>',
      );
    case "divein":
      return symbol(
        repeat(9, (i) => {
          const h = [11, 23, 36, 44, 32, 20, 28, 18, 9][i];
          return `<rect x="${i * 5.35 + 1}" y="${24 - h / 2}" width="3.6" height="${h}" rx="1.8"/>`;
        }),
      );
    case "agents":
      return pair;
    case "latency":
      return symbol(
        repeat(
          10,
          (i) =>
            `<path transform="rotate(${i * 18} 24 24)" d="M21 1h6l-2 23 2 23h-6l2-23Z"/>`,
        ),
      );
    case "monitor":
      return symbol(
        repeat(
          6,
          (i) =>
            `<path d="M${i * 2} ${6 + i * 6}h${37 - i * 0.4}v4H${i * 2}Z"/>`,
        ),
      );
    default:
      return symbol('<path d="M5 20h15V5h8v15h15v8H28v15h-8V28H5Z"/>');
  }
}
