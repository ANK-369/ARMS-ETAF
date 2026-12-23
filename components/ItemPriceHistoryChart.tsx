import React from 'react';
import { X } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PriceHistoryPoint } from '../services/priceAnalysis';
import { formatEthiopianDate } from '../services/ethiopianDate';
import { useLanguage } from '../contexts/LanguageContext';

export interface ItemPriceHistoryChartProps {
  history: PriceHistoryPoint[];
  avgPrice: number;
  lineColor: string;
  onClose: () => void;
  firstPrice?: number;
  showFirstPriceLine?: boolean;
}

const formatChartNum = (value: number): string => {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
};

const ItemPriceHistoryChart: React.FC<ItemPriceHistoryChartProps> = ({
  history,
  avgPrice,
  lineColor,
  onClose,
  firstPrice,
  showFirstPriceLine = false,
}) => {
  const { t, language } = useLanguage();
  const hasFirstLine = showFirstPriceLine && typeof firstPrice === 'number' && Number.isFinite(firstPrice);

  return (
    <div className="border-t border-gold-500/40 bg-slate-950/90 p-3 space-y-2 min-w-0">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-300 min-w-0">
          {hasFirstLine && (
            <span className="flex items-center gap-1 break-words">
              <span className="inline-block w-3 h-0.5 bg-amber-400 border-t border-dashed border-amber-400 shrink-0" />
              {t('pi_firstPrice')}: {formatChartNum(firstPrice!)} {t('vf_birr')}
            </span>
          )}
          <span className="flex items-center gap-1 break-words">
            <span className="inline-block w-3 h-0.5 bg-sky-400 border-t border-dashed border-sky-400 shrink-0" />
            {t('vf_paAverage')}: {formatChartNum(avgPrice)} {t('vf_birr')}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" />
            {t('vf_paLow')}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
            {t('vf_paHigh')}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('vf_close')}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-gray-200 shrink-0 cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      <div className="w-full h-[220px] min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={history}
            margin={{ top: 12, right: 10, left: -12, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis
              dataKey="label"
              stroke="#94a3b8"
              tick={{ fontSize: 10, fill: '#cbd5e1' }}
              interval="preserveStartEnd"
            />
            <YAxis
              stroke="#94a3b8"
              tick={{ fontSize: 10, fill: '#cbd5e1' }}
              width={52}
              domain={['auto', 'auto']}
            />
            {hasFirstLine && (
              <ReferenceLine
                y={firstPrice!}
                stroke="#f59e0b"
                strokeDasharray="3 3"
                strokeWidth={1.5}
                ifOverflow="extendDomain"
              />
            )}
            <ReferenceLine
              y={avgPrice}
              stroke="#38bdf8"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              ifOverflow={hasFirstLine ? 'extendDomain' : 'discard'}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0f172a',
                borderColor: '#475569',
                borderRadius: '8px',
                fontSize: '12px',
                color: '#f8fafc',
              }}
              labelFormatter={(_label, payload) => {
                const rawDate = payload?.[0]?.payload?.date;
                return rawDate
                  ? formatEthiopianDate(rawDate, language)
                  : String(_label || '');
              }}
              formatter={(value: any) => [
                `${formatChartNum(Number(value || 0))} ${t('vf_birr')}`,
                t('vf_unitPrice'),
              ]}
            />
            <Line
              type="monotone"
              dataKey="price"
              stroke={lineColor}
              strokeWidth={2.5}
              isAnimationActive={false}
              dot={(dotProps: any) => {
                const { cx, cy, payload, index } = dotProps;
                if (typeof cx !== 'number' || typeof cy !== 'number') {
                  return <g key={index} />;
                }
                const isLow = Boolean(payload?.isLow);
                const isHigh = Boolean(payload?.isHigh);
                const fill = isHigh
                  ? '#fbbf24'
                  : isLow
                    ? '#34d399'
                    : lineColor;
                const radius = isHigh || isLow ? 5.5 : 3.5;
                return (
                  <circle
                    key={`dot-${index}`}
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill={fill}
                    stroke="#0f172a"
                    strokeWidth={1.5}
                  />
                );
              }}
              activeDot={{ r: 6.5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default ItemPriceHistoryChart;
