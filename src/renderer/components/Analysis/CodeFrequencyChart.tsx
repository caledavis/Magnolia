import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { layoutChart, type ChartCode, type ChartView, type PercentOf } from './code-frequency-chart'
import { ChartDrawing, ChartFrame, CHART_HEIGHT, useBoxWidth, type ChartColumn } from './FrequencyChart'
import { useChartFont } from '../../utils/use-theme-svg-colors'

interface Props {
  view: ChartView
  percentOf: PercentOf
  codes: ChartCode[]
  /** All, and then the table's columns. */
  columns: ChartColumn[]
  /** Percentages, by code and then column. */
  values: number[][]
  /** The column shown (its place in `columns`). */
  selected: number
  onSelect: (column: number) => void
  onOpen: (codeGuid: string, column: number) => void
  onRemove: (codeGuid: string) => void
}

/** Code Frequencies' chart: the chosen document's (or group's) codes, as
 *  bars or as a grid of blocks. */
export function CodeFrequencyChart({ view, percentOf, codes, columns, values, selected, onSelect, onOpen, onRemove }: Props) {
  const { t } = useTranslation()
  const { font } = useChartFont()
  const [boxRef, width] = useBoxWidth()
  const column = columns[selected]
  const rtl = document.documentElement.dir === 'rtl'
  const chart = useMemo(
    () => layoutChart(view, codes, values.map((row) => row[selected] ?? 0), width, CHART_HEIGHT, rtl, { font, removable: true }),
    [view, codes, values, selected, width, rtl, font]
  )
  return (
    <ChartFrame columns={columns} selected={selected} onSelect={onSelect} boxRef={boxRef} scrolls={view === 'bars'} empty={chart.items.length === 0 ? t('codeFreq.gridEmpty') : null}>
      <ChartDrawing
        chart={chart}
        font={font}
        label={column?.label}
        titleOf={({ code, label }) => percentOf === 'document'
          ? t('codeFreq.barTitle', { code: code.name, value: label, column: column?.label })
          : selected === 0
            ? t('codeFreq.gridShareAll', { code: code.name, value: label })
            : t('codeFreq.gridShare', { code: code.name, value: label, column: column?.label })}
        onOpen={(guid) => onOpen(guid, selected)}
        onRemove={onRemove}
      />
    </ChartFrame>
  )
}
