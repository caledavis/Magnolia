import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { ChartDrawing, ChartFrame, CHART_HEIGHT, useBoxWidth, type ChartColumn } from './FrequencyChart'
import { layoutCloud, layoutWordBars, type WordCount } from './word-frequency-chart'
import { useChartFont, useThemeSvgColors } from '../../utils/use-theme-svg-colors'

interface Props {
  view: 'bars' | 'cloud'
  /** All, and then the table's columns. */
  columns: ChartColumn[]
  /** The column shown (its place in `columns`), and its most frequent words. */
  selected: number
  words: WordCount[]
  onSelect: (column: number) => void
  onOpen: (word: string) => void
}

/** Word Frequencies' chart: the chosen document's (or group's) words, as
 *  bars or as a cloud. */
export function WordFrequencyChart({ view, columns, selected, words, onSelect, onOpen }: Props) {
  const { t } = useTranslation()
  const { accent } = useThemeSvgColors()
  const { font } = useChartFont()
  const [boxRef, width] = useBoxWidth()
  const series = columns[selected].label
  const rtl = document.documentElement.dir === 'rtl'
  const bars = useMemo(
    () => (view === 'bars' ? layoutWordBars(words, width, accent, rtl, font) : null),
    [view, words, width, accent, rtl, font]
  )
  // (Where the box is narrower than this, the cloud is shrunk to fit.)
  const cloudWidth = Math.max(600, width)
  const cloud = useMemo(
    () => (view === 'cloud' ? layoutCloud(words, cloudWidth, CHART_HEIGHT, accent, font) : []),
    [view, words, cloudWidth, accent, font]
  )
  return (
    <ChartFrame columns={columns} selected={selected} onSelect={onSelect} boxRef={boxRef} scrolls={view === 'bars'} empty={words.length === 0 ? t('words.noWords') : null}>
      {bars ? (
        <ChartDrawing
          chart={bars}
          font={font}
          label={series}
          titleOf={({ code, label }) => selected === 0
            ? t('words.barTitle', { word: code.name, count: label })
            : t('words.barTitleSeries', { word: code.name, count: label, series })}
          onOpen={onOpen}
        />
      ) : (
        <svg viewBox={`0 0 ${cloudWidth} ${CHART_HEIGHT}`} width="100%" height={CHART_HEIGHT} role="group" aria-label={series} style={{ display: 'block' }}>
          {cloud.map((c) => (
            <text
              key={c.word}
              x={c.x}
              y={c.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={c.size}
              fontFamily={font}
              fontWeight={c.weight}
              fill={c.colour}
              style={{ cursor: 'pointer' }}
              onClick={() => onOpen(c.word)}
            >
              <title>{t('words.cloudTitle', { word: c.word, count: c.count })}</title>
              {c.word}
            </text>
          ))}
        </svg>
      )}
    </ChartFrame>
  )
}
