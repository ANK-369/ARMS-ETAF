import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { X } from 'lucide-react';
import { Expense } from '../types';
import {
  buildPriceInsights,
  PriceInsightBucket,
  PriceInsightItem,
} from '../services/priceAnalysis';
import {
  ETHIOPIAN_MONTHS,
  ETHIOPIAN_MONTHS_AMHARIC,
  formatEthiopianDate,
} from '../services/ethiopianDate';
import { useLanguage } from '../contexts/LanguageContext';
import ItemPriceHistoryChart from './ItemPriceHistoryChart';

export interface PriceInsightsProps {
  expenses: Expense[];
  selectedYear: string | number;
  selectedMonth: string | number;
  volatilityView: 'monthly' | 'daily';
}

type InsightsView = 'item' | 'time';
type InsightsFilter = 'all' | 'rising' | 'falling';
type InsightsMeasure = 'birr' | 'pct';

const formatInt = (value: number): string => {
  if (!Number.isFinite(value)) return '0';
  return Math.abs(Math.round(value)).toLocaleString('en-US');
};

const formatNum = (value: number): string => {
  if (!Number.isFinite(value)) return '0';
  return Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: 2 });
};

const formatPct = (value: number | null): string => {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${Math.abs(value).toFixed(1)}%`;
};

const formatAxisValue = (value: number, measure: InsightsMeasure): string => {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (measure === 'pct') {
    return `${abs.toFixed(1)}%`;
  }
  return Math.round(abs).toLocaleString('en-US');
};

const PriceInsights: React.FC<PriceInsightsProps> = ({
  expenses,
  selectedYear,
  selectedMonth,
  volatilityView,
}) => {
  const { t, language } = useLanguage();
  const scope: 'thisMonth' | 'untilMonth' =
    volatilityView === 'daily' ? 'thisMonth' : 'untilMonth';

  const [view, setView] = useState<InsightsView>('item');
  const [filter, setFilter] = useState<InsightsFilter>('all');
  const [measure, setMeasure] = useState<InsightsMeasure>('birr');
  const [expandedItemKey, setExpandedItemKey] = useState<string | null>(null);
  const [selectedBucketKey, setSelectedBucketKey] = useState<string | null>(null);
  const [showAllItems, setShowAllItems] = useState<boolean>(false);

  // Close any open item chart or bucket detail panel on scope/date/view/filter change
  useEffect(() => {
    setExpandedItemKey(null);
    setSelectedBucketKey(null);
    setShowAllItems(false);
  }, [volatilityView, selectedYear, selectedMonth, view, filter]);

  const insights = useMemo(
    () => buildPriceInsights(expenses, selectedYear, selectedMonth, scope),
    [expenses, selectedYear, selectedMonth, scope]
  );

  const filteredItems = useMemo(() => {
    const base =
      filter === 'all'
        ? insights.items
        : insights.items.filter((item) => item.direction === filter);

    return [...base].sort((a, b) => {
      if (measure === 'pct') {
        return (
          b.absPct - a.absPct ||
          b.absNet - a.absNet ||
          a.itemName.localeCompare(b.itemName)
        );
      }
      return (
        b.absNet - a.absNet ||
        b.absPct - a.absPct ||
        a.itemName.localeCompare(b.itemName)
      );
    });
  }, [insights.items, filter, measure]);

  const visibleItems = showAllItems ? filteredItems : filteredItems.slice(0, 5);
  const maxBarValue = useMemo(() => {
    if (filteredItems.length === 0) return 0;
    return filteredItems.reduce((max, item) => {
      const val = measure === 'pct' ? item.absPct : item.absNet;
      return val > max ? val : max;
    }, 0);
  }, [filteredItems, measure]);

  const formatBucketTitle = (bucketKey: string): string => {
    if (scope === 'thisMonth') {
      return formatEthiopianDate(bucketKey, language);
    }
    const parts = bucketKey.split('-');
    if (parts.length === 2) {
      const mIdx = parseInt(parts[1], 10) - 1;
      const mName =
        language === 'am' ? ETHIOPIAN_MONTHS_AMHARIC[mIdx] : ETHIOPIAN_MONTHS[mIdx];
      if (mName) return `${mName} ${parts[0]}`;
    }
    return bucketKey;
  };

  const chartData = useMemo(() => {
    return insights.buckets.map((b) => {
      const value =
        filter === 'rising'
          ? measure === 'pct'
            ? (b.cumExtraPct ?? 0)
            : b.cumExtra
          : filter === 'falling'
            ? measure === 'pct'
              ? (b.cumGainPct ?? 0)
              : b.cumGain
            : measure === 'pct'
              ? (b.cumNetPct ?? 0)
              : b.cumNet;
      return {
        key: b.key,
        label: b.label,
        value,
        bucket: b,
      };
    });
  }, [insights.buckets, filter, measure]);

  const chartTicks = useMemo(() => {
    if (chartData.length <= 6) return undefined;
    const len = chartData.length;
    return chartData
      .filter((_, idx) => idx === 0 || idx === len - 1 || idx % 2 === 0)
      .map((d) => d.label);
  }, [chartData]);

  const chartDomain = useMemo((): [number, number] => {
    if (chartData.length === 0) return [0, 1];
    let min = Infinity;
    let max = -Infinity;
    chartData.forEach((d) => {
      if (d.value < min) min = d.value;
      if (d.value > max) max = d.value;
    });
    if (filter === 'all') {
      min = Math.min(0, min);
      max = Math.max(0, max);
    } else {
      min = 0;
      max = Math.max(0, max);
    }
    if (min === max) {
      return [min, max + 1];
    }
    return [min, max];
  }, [chartData, filter]);

  const hasNegativeValue = useMemo(
    () => chartData.some((d) => d.value < 0),
    [chartData]
  );

  const zeroLabelAlignRight = useMemo(() => {
    if (filter !== 'all' || chartData.length <= 1) return false;
    const [min, max] = chartDomain;
    const span = max - min;
    if (span <= 0) return false;
    const plotHeight = 154; // h-[220px] - top(18) - bottom(18) - XAxis(~30)
    const firstVal = chartData[0].value;
    const firstDotOffsetFromZero = -(firstVal / span) * plotHeight;
    const labelOffsetFromZero = -6;
    return Math.abs(firstDotOffsetFromZero - labelOffsetFromZero) <= 14;
  }, [chartData, chartDomain, filter]);

  const activeBucket: PriceInsightBucket | null = useMemo(() => {
    if (!selectedBucketKey) return null;
    return insights.buckets.find((b) => b.key === selectedBucketKey) || null;
  }, [selectedBucketKey, insights.buckets]);

  const handleToggleBucket = (bucketKey: string) => {
    setSelectedBucketKey((prev) => (prev === bucketKey ? null : bucketKey));
  };

  if (insights.comparedCount === 0) {
    return (
      <div className="bg-military-900/40 border border-gray-800 rounded-xl p-4 text-center text-xs text-gray-400 leading-relaxed break-words">
        {t('pi_noCompared')}
      </div>
    );
  }

  const chipGroupClass =
    'flex flex-wrap items-center gap-1 bg-black/40 rounded-lg p-1 border border-gray-700 w-full sm:w-fit';
  const getChipClass = (active: boolean) =>
    `min-h-[40px] px-3 py-1.5 text-[11px] sm:text-xs font-bold rounded transition flex items-center justify-center text-center leading-snug break-words cursor-pointer ${
      active
        ? 'bg-gold-500 text-black'
        : 'text-gray-300 hover:text-white'
    }`;

  // Reconciliation values based on the bars matching the active filter
  const reconcileRed = filter === 'falling' ? 0 : insights.sumRed;
  const reconcileGreen = filter === 'rising' ? 0 : insights.sumGreen;
  const reconcileNet = reconcileRed - reconcileGreen;

  return (
    <div className="space-y-3 min-w-0">
      {/* Three rows of wrapping 40px chips */}
      <div className="flex flex-col gap-2 min-w-0">
        <div className={chipGroupClass} role="group" aria-label="view">
          <button
            type="button"
            onClick={() => setView('item')}
            className={`${getChipClass(view === 'item')} flex-1 sm:flex-initial`}
          >
            {t('pi_viewByItem')}
          </button>
          <button
            type="button"
            onClick={() => setView('time')}
            className={`${getChipClass(view === 'time')} flex-1 sm:flex-initial`}
          >
            {t('pi_viewByTime')}
          </button>
        </div>

        <div className={chipGroupClass} role="group" aria-label="filter">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`${getChipClass(filter === 'all')} flex-1 sm:flex-initial`}
          >
            {t('pi_filterAll')}
          </button>
          <button
            type="button"
            onClick={() => setFilter('rising')}
            className={`${getChipClass(filter === 'rising')} flex-1 sm:flex-initial`}
          >
            {t('pi_filterRise')}
          </button>
          <button
            type="button"
            onClick={() => setFilter('falling')}
            className={`${getChipClass(filter === 'falling')} flex-1 sm:flex-initial`}
          >
            {t('pi_filterFall')}
          </button>
        </div>

        <div className={chipGroupClass} role="group" aria-label="measure">
          <button
            type="button"
            onClick={() => setMeasure('birr')}
            className={`${getChipClass(measure === 'birr')} flex-1 sm:flex-initial`}
          >
            {t('pi_measureBirr')}
          </button>
          <button
            type="button"
            onClick={() => setMeasure('pct')}
            className={`${getChipClass(measure === 'pct')} flex-1 sm:flex-initial`}
          >
            {t('pi_measurePct')}
          </button>
        </div>
      </div>

      {view === 'item' ? (
        <div className="space-y-2.5 min-w-0">
          {filteredItems.length === 0 ? (
            <div className="bg-military-900/40 border border-gray-800 rounded-xl p-4 text-center text-xs text-gray-400 leading-relaxed break-words">
              {t('pi_noCompared')}
            </div>
          ) : (
            <div className="space-y-2 min-w-0">
              {visibleItems.map((item: PriceInsightItem) => {
                const isRising = item.direction === 'rising';
                const rawVal = measure === 'pct' ? item.absPct : item.absNet;
                const widthPct =
                  maxBarValue > 0 ? Math.max(4, (rawVal / maxBarValue) * 100) : 0;
                const isOpen = expandedItemKey === item.key;
                const valueText =
                  measure === 'pct'
                    ? formatPct(item.absPct)
                    : `${formatInt(item.absNet)} ${t('birr')}`;
                const unitText = item.measurement ? t(item.measurement) : '';

                return (
                  <div
                    key={item.key}
                    className={`rounded-xl border overflow-hidden min-w-0 transition ${
                      isOpen
                        ? 'border-gold-500/60 bg-slate-950/70'
                        : 'border-gray-800 bg-military-900/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedItemKey((prev) =>
                          prev === item.key ? null : item.key
                        )
                      }
                      aria-expanded={isOpen}
                      className="w-full min-h-[44px] p-2.5 text-left hover:bg-slate-800/40 transition cursor-pointer min-w-0"
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5 min-w-0">
                        <span className="text-xs font-bold text-white leading-snug break-words min-w-0 flex-1">
                          {item.itemName}
                          {unitText ? ` (${unitText})` : ''}
                        </span>
                        <span
                          className={`text-[11px] font-bold shrink-0 whitespace-nowrap leading-snug ${
                            isRising ? 'text-red-400' : 'text-green-400'
                          }`}
                        >
                          {isRising
                            ? `▲ ${t('pi_tagRise')}`
                            : `▼ ${t('pi_tagFall')}`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex-1 min-w-[40px] h-3 rounded bg-slate-800/90 overflow-hidden">
                          <div
                            className={`h-full rounded ${
                              isRising ? 'bg-red-500' : 'bg-green-500'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <span
                          className={`text-xs font-mono font-bold shrink-0 whitespace-nowrap ${
                            isRising ? 'text-red-400' : 'text-green-400'
                          }`}
                        >
                          {valueText}
                        </span>
                      </div>
                    </button>

                    {isOpen && (
                      <ItemPriceHistoryChart
                        history={item.history}
                        avgPrice={item.avgPrice}
                        firstPrice={item.firstPrice}
                        showFirstPriceLine
                        lineColor={isRising ? '#ef4444' : '#22c55e'}
                        onClose={() => setExpandedItemKey(null)}
                      />
                    )}
                  </div>
                );
              })}

              {filteredItems.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllItems((prev) => !prev)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-gray-700 bg-slate-950/60 hover:bg-slate-800/60 text-xs font-bold text-gold-400 transition cursor-pointer leading-snug break-words"
                >
                  {showAllItems
                    ? t('pi_showLess')
                    : t('pi_showAll').replace('{n}', String(filteredItems.length))}
                </button>
              )}
            </div>
          )}

          {/* Reconciliation line */}
          <div className="pt-2 border-t border-gray-800 space-y-1 min-w-0">
            <p className="text-xs font-semibold text-gray-200 leading-relaxed break-words whitespace-normal">
              <span className="text-red-400">
                {t('pi_reconcileRise')} {formatInt(reconcileRed)} {t('birr')}
              </span>
              {' − '}
              <span className="text-green-400">
                {t('pi_reconcileFall')} {formatInt(reconcileGreen)} {t('birr')}
              </span>
              {' = '}
              <span
                className={
                  reconcileNet > 0
                    ? 'text-red-400 font-bold'
                    : reconcileNet < 0
                      ? 'text-green-400 font-bold'
                      : 'text-gray-200 font-bold'
                }
              >
                {t('pi_reconcileNet')} {formatInt(reconcileNet)} {t('birr')}
                {reconcileNet > 0
                  ? ` ${t('vf_paExtraShort')}`
                  : reconcileNet < 0
                    ? ` ${t('vf_paSavingShort')}`
                    : ''}
              </span>
            </p>
            {filter === 'all' && insights.hasOffset && (
              <p className="text-[11px] text-gray-400 leading-relaxed break-words whitespace-normal">
                {t('pi_reconcileOffsetNote')}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2 min-w-0">
          {filter === 'all' && (
            <div className="text-[11px] font-bold text-red-400 pl-1 leading-snug">
              {t('pi_axisExtraTop')}
            </div>
          )}

          <div className="w-full h-[220px] max-h-[240px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 18, right: 12, left: 0, bottom: 18 }}
                onClick={(state: any) => {
                  const idx = state?.activeTooltipIndex;
                  if (typeof idx === 'number' && chartData[idx]) {
                    handleToggleBucket(chartData[idx].key);
                  } else if (state?.activePayload?.[0]?.payload?.key) {
                    handleToggleBucket(state.activePayload[0].payload.key);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis
                  dataKey="label"
                  stroke="#94a3b8"
                  tick={{ fontSize: 10 }}
                  tickMargin={6}
                  interval={chartTicks ? 0 : 'preserveStartEnd'}
                  ticks={chartTicks}
                />
                <YAxis
                  stroke="#94a3b8"
                  tick={{ fontSize: 10 }}
                  width={50}
                  domain={chartDomain}
                  tickFormatter={(val: number) => formatAxisValue(val, measure)}
                />
                {filter === 'all' && (
                  <ReferenceLine
                    y={0}
                    stroke="#64748b"
                    strokeWidth={1}
                    label={(props: any) => {
                      const vb = props?.viewBox;
                      if (!vb || typeof vb.x !== 'number' || typeof vb.y !== 'number') {
                        return <g />;
                      }
                      const lineWidth = typeof vb.width === 'number' ? vb.width : 0;
                      const x = zeroLabelAlignRight ? vb.x + lineWidth - 6 : vb.x + 6;
                      const y = vb.y - 6;
                      return (
                        <text
                          x={x}
                          y={y}
                          textAnchor={zeroLabelAlignRight ? 'end' : 'start'}
                          dominantBaseline="auto"
                          fill="#94a3b8"
                          fontSize={10}
                          pointerEvents="none"
                        >
                          {t('pi_zeroLine')}
                        </text>
                      );
                    }}
                  />
                )}
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#d4af37',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#fff',
                  }}
                  labelFormatter={(_label, payload) => {
                    const key = payload?.[0]?.payload?.key;
                    return key ? formatBucketTitle(String(key)) : String(_label || '');
                  }}
                  formatter={(value: any) => {
                    const num = Number(value ?? 0);
                    const formatted =
                      measure === 'pct'
                        ? formatPct(num)
                        : `${formatInt(num)} ${t('birr')}`;
                    if (filter === 'rising') return [formatted, t('vf_paExtraShort')];
                    if (filter === 'falling') return [formatted, t('vf_paSavingShort')];
                    if (num > 0) return [formatted, t('vf_paExtraShort')];
                    if (num < 0) return [formatted, t('vf_paSavingShort')];
                    return [formatted, t('pi_zeroLine')];
                  }}
                />
                <Line
                  type="linear"
                  dataKey="value"
                  stroke={
                    filter === 'rising'
                      ? '#ef4444'
                      : filter === 'falling'
                        ? '#22c55e'
                        : '#d4af37'
                  }
                  strokeWidth={2}
                  isAnimationActive={false}
                  dot={(dotProps: any) => {
                    const { cx, cy, value, payload, index } = dotProps;
                    if (typeof cx !== 'number' || typeof cy !== 'number') {
                      return <g key={`empty-${index}`} />;
                    }
                    const isSelected = selectedBucketKey === payload?.key;
                    const fill =
                      filter === 'rising'
                        ? '#ef4444'
                        : filter === 'falling'
                          ? '#22c55e'
                          : Number(value) > 0
                            ? '#ef4444'
                            : Number(value) < 0
                              ? '#22c55e'
                              : '#94a3b8';
                    return (
                      <circle
                        key={`pt-${payload?.key || index}`}
                        cx={cx}
                        cy={cy}
                        r={isSelected ? 6.5 : 4.5}
                        fill={fill}
                        stroke={isSelected ? '#ffffff' : '#0f172a'}
                        strokeWidth={2}
                        style={{ cursor: 'pointer' }}
                      />
                    );
                  }}
                  activeDot={{ r: 6.5, stroke: '#ffffff', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {filter === 'all' && hasNegativeValue && (
            <div className="text-[11px] font-bold text-green-400 pl-1 leading-snug">
              {t('pi_axisGainBottom')}
            </div>
          )}

          {activeBucket && (
            <div className="bg-military-900/70 border border-gold-500/40 rounded-xl p-3 space-y-2 min-w-0">
              <div className="flex items-start justify-between gap-2 border-b border-gray-800 pb-2">
                <div className="text-sm font-bold text-white leading-snug break-words min-w-0">
                  {formatBucketTitle(activeBucket.key)}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBucketKey(null)}
                  aria-label={t('close')}
                  className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-700 text-gray-200 transition cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-1.5 min-w-0">
                {activeBucket.lines.map((line, idx) => {
                  const unitText = line.measurement ? t(line.measurement) : '';
                  const isExtra = line.impact > 0;
                  const isGain = line.impact < 0;
                  return (
                    <div
                      key={`${line.itemName}-${line.measurement}-${line.date}-${idx}`}
                      className={`rounded-lg px-2.5 py-2 border text-xs leading-relaxed break-words min-w-0 ${
                        isExtra
                          ? 'bg-slate-950/70 border-red-900/40'
                          : isGain
                            ? 'bg-slate-950/70 border-green-900/40'
                            : 'bg-slate-950/70 border-gray-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                        <span className="font-bold text-white break-words">
                          {line.itemName}
                          {unitText ? ` (${unitText})` : ''}
                        </span>
                        <span
                          className={`font-mono font-bold whitespace-nowrap ${
                            isExtra
                              ? 'text-red-400'
                              : isGain
                                ? 'text-green-400'
                                : 'text-gray-300'
                          }`}
                        >
                          {isExtra
                            ? `${t('vf_paExtraShort')}: ${formatInt(line.impact)} ${t('birr')}`
                            : isGain
                              ? `${t('vf_paSavingShort')}: ${formatInt(line.impact)} ${t('birr')}`
                              : t('pi_zeroLine')}
                        </span>
                      </div>
                      <div className="text-[11px] text-gray-300 mt-0.5 break-words">
                        {t('pi_qtyLabel')}: {formatNum(line.qty)}
                        {unitText ? ` ${unitText}` : ''}
                        {' • '}
                        {t('pi_priceLabel')}: {formatNum(line.price)} {t('birr')}
                        {' • '}
                        {t('pi_firstPrice')}: {formatNum(line.firstPrice)} {t('birr')}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PriceInsights;
