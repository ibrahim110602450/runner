/** Tiny pixel character preview (static) for the landing page. */
export function PixelCharacter({ scale = 6, className }: { scale?: number; className?: string }) {
  // 20x38 character on transparent background, painted via SVG <rect> elements
  const px = (x: number, y: number, w: number, h: number, fill: string, key: string) => (
    <rect key={key} x={x} y={y} width={w} height={h} fill={fill} />
  );
  const rects: React.ReactNode[] = [];
  let i = 0;
  const add = (x: number, y: number, w: number, h: number, fill: string) =>
    rects.push(px(x, y, w, h, fill, `r${i++}`));

  // hair
  add(3, 0, 14, 6, "#111111");
  add(1, 3, 3, 3, "#111111");
  add(16, 3, 3, 3, "#111111");
  add(5, -2, 2, 3, "#111111");
  add(9, -3, 2, 4, "#111111");
  add(13, -2, 2, 3, "#111111");
  // face
  add(4, 6, 12, 10, "#C8956C");
  // tattoo
  for (const x of [6, 7, 9, 11, 12]) add(x, 8, 1, 1, "#5a4030");
  // eyes
  add(6, 12, 2, 2, "#000");
  add(12, 12, 2, 2, "#000");
  // body
  add(2, 16, 16, 14, "#1a1a1a");
  add(2, 16, 16, 2, "#0a0a0a");
  // arms
  add(0, 18, 3, 10, "#1a1a1a");
  add(17, 18, 3, 10, "#1a1a1a");
  // legs
  add(4, 30, 4, 6, "#222");
  add(12, 30, 4, 6, "#222");
  // shoes
  add(3, 34, 6, 3, "#000");
  add(11, 34, 6, 3, "#000");

  return (
    <svg
      className={className}
      width={20 * scale}
      height={42 * scale}
      viewBox="-2 -4 24 42"
      style={{ imageRendering: "pixelated" as const }}
      shapeRendering="crispEdges"
    >
      {rects}
    </svg>
  );
}
