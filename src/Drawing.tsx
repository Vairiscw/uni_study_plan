import type { Scene } from './scene.ts'
export function Drawing({ scene }: { scene: Scene }) {
  return (
    <>
      {scene.shapes.map((a, i) => {
        if (a.type === 'path')
          return (
            <path
              key={i}
              d={a.d}
              fill={a.fill}
              fillRule="evenodd"
              transform={`translate(${a.x} ${a.y}) scale(${a.scale})`}
            />
          )
        if (a.type === 'image') return <image key={i} href={a.url} x={a.x} y={a.y} width={a.w} height={a.h} />
        return (
          <text
            key={i}
            x={a.x}
            y={a.y}
            fontFamily={a.family}
            fontSize={a.size}
            fontWeight={a.weight}
            fill={a.fill}
            style={{ fontKerning: 'none', fontVariantLigatures: 'none' }}
          >
            {a.text}
          </text>
        )
      })}
    </>
  )
}
