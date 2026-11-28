'use client'

// ============================================================
// HDChart — thin wrapper around the ORIGINAL Chart.js component.
// Every chart in the whole system renders through this, using
// chart.js directly (new Chart(canvas, config)) as required.
//
// Chart.js reliability fixes baked in:
//   • chart is created ONCE per mount, then updated IN PLACE
//     (data/options swap + update()) — no destroy/re-create churn,
//     no flicker and no "Canvas is already in use" errors
//   • any stale chart attached to the canvas is destroyed first
//   • an extra repaint after layout settles (rAF + timeout) fixes
//     partial first draws inside tabs/sheets/dynamic grids
//   • cleanup always destroys the instance (no leaks on unmount)
// Tick labels / tooltips are localized: Bengali digits (০-৯)
// when lang='bn', English digits (0-9) when lang='en'.
// ============================================================
import { useEffect, useRef } from 'react'
import { Chart, registerables, type ChartConfiguration } from 'chart.js'
import { bnNum } from '@/lib/client'

Chart.register(...registerables)

export type Lang = 'bn' | 'en'

/** shared Chart.js defaults for a consistent Hotspot Lagbe look */
export function hdChartOptions(lang: Lang, fmtY?: (v: number) => string) {
  const bn = lang === 'bn'
  const loc = (v: unknown) => bn ? bnNum(String(v)) : String(v)
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 500 },
    plugins: {
      legend: {
        display: true,
        labels: {
          color: '#57534e',
          boxWidth: 12,
          boxHeight: 12,
          borderRadius: 3,
          useBorderRadius: true,
          font: { family: "'Noto Serif Bangla', Georgia, serif", size: 11 },
        },
      },
      tooltip: {
        backgroundColor: 'rgba(28,25,23,0.94)',
        padding: 10,
        cornerRadius: 10,
        titleFont: { family: "'Noto Serif Bangla', Georgia, serif", size: 12 },
        bodyFont: { family: "'Noto Serif Bangla', Georgia, serif", size: 12 },
        callbacks: {
          label: (ctx: any) => {
            const v = typeof ctx.parsed === 'object' ? (ctx.parsed.y ?? ctx.parsed.r ?? 0) : ctx.parsed
            const label = ctx.dataset.label ? ctx.dataset.label + ': ' : ''
            return loc(label + (fmtY ? fmtY(Number(v)) : String(v)))
          },
          title: (items: any[]) => items.map(i => loc(i.label)),
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { color: '#e7e5e4' },
        ticks: {
          color: '#78716c',
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 8,
          font: { family: "'Noto Serif Bangla', Georgia, serif", size: 10 },
          callback(this: any, _: unknown, i: number) {
            const lbl: string = (this as any).getLabelForValue(i as unknown as number)
            return loc(lbl)
          },
        },
      },
      y: {
        beginAtZero: true,
        grid: { color: '#f0eeeb' },
        border: { display: false },
        ticks: {
          color: '#78716c',
          maxTicksLimit: 6,
          font: { family: "'Noto Serif Bangla', Georgia, serif", size: 10 },
          callback: (v: unknown) => loc(fmtY ? fmtY(Number(v)) : String(v)),
        },
      },
    },
  }
}

/** palette (no blue/indigo) */
export const HD_COLORS = {
  rose: '#f43f5e',
  teal: '#0d9488',
  amber: '#f59e0b',
  emerald: '#10b981',
  stone: '#a8a29e',
  violet: '#c084fc',
  orange: '#fb923c',
  lime: '#a3e635',
  red: '#ef4444',
}

export default function HDChart({
  config,
  height = 220,
  ariaLabel,
  className = '',
}: {
  config: ChartConfiguration
  height?: number
  ariaLabel?: string
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const chartRef = useRef<Chart | null>(null)

  // create ONCE per mount with the ORIGINAL Chart.js (first config)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    // safety: never attach twice to the same canvas
    Chart.getChart(canvas)?.destroy()
    chartRef.current = new Chart(canvas, config)
    // repaint once the layout has settled (prevents partial first
    // draws when the canvas mounts inside a layout that is settling)
    const repaint = () => chartRef.current?.resize()
    const raf = requestAnimationFrame(repaint)
    const tm = setTimeout(repaint, 300)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(tm)
      chartRef.current?.destroy()
      chartRef.current = null
    }
  }, [])

  // live updates happen IN PLACE — smooth, flicker-free, no re-creation
  useEffect(() => {
    const c = chartRef.current
    if (!c) return
    c.data = config.data
    if (config.options) c.options = config.options as Chart['options']
    c.update()
  }, [config])

  return (
    <div className={className} style={{ position: 'relative', height }}>
      <canvas ref={canvasRef} role="img" aria-label={ariaLabel || 'chart'} />
    </div>
  )
}
