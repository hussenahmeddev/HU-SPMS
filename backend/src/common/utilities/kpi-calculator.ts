import { KpiDirection, KpiMeasurementType } from '@/common/enums/domain.enums';

export interface KpiCalculationInput {
  measurementType: KpiMeasurementType;
  direction: KpiDirection;
  baselineValue: number;
  targetValue: number;
  actualValue: number;
}

export interface KpiCalculationResult {
  achievementPercent: number;
  variance: number;
  status: 'EXCEEDING' | 'ON_TRACK' | 'WARNING' | 'CRITICAL';
}

export function calculateKpiAchievement(input: KpiCalculationInput): KpiCalculationResult {
  const { measurementType, direction, baselineValue, targetValue, actualValue } = input;

  if (actualValue < 0 && measurementType !== KpiMeasurementType.NUMBER) {
    throw new Error('Actual KPI value cannot be negative for this measurement type.');
  }

  let pct = 0;

  if (measurementType === KpiMeasurementType.BINARY) {
    // 1 or target met => 100%, 0 => 0%
    pct = actualValue >= 1 ? 100 : 0;
  } else if (measurementType === KpiMeasurementType.MILESTONE) {
    if (targetValue <= 0) {
      pct = actualValue > 0 ? 100 : 0;
    } else {
      pct = (actualValue / targetValue) * 100;
    }
  } else if (direction === KpiDirection.LOWER_IS_BETTER) {
    // Configurable inverse calculation using approved baseline & target
    if (actualValue <= targetValue) {
      pct = 100;
    } else if (baselineValue > targetValue) {
      const span = baselineValue - targetValue;
      const progress = baselineValue - actualValue;
      pct = Math.max(0, (progress / span) * 100);
    } else {
      pct = targetValue === 0 ? 0 : Math.max(0, (targetValue / actualValue) * 100);
    }
  } else {
    // Higher is better (Percentage, Number, Currency)
    if (targetValue === 0) {
      pct = actualValue > 0 ? 100 : 0;
    } else {
      pct = (actualValue / targetValue) * 100;
    }
  }

  // Clamp sensible upper bound to prevent runaway percentages in charts
  const clamped = Number(Math.max(0, Math.min(200, pct)).toFixed(2));
  const variance = Number((actualValue - targetValue).toFixed(2));

  const status =
    clamped >= 100
      ? 'EXCEEDING'
      : clamped >= 80
        ? 'ON_TRACK'
        : clamped >= 60
          ? 'WARNING'
          : 'CRITICAL';

  return { achievementPercent: clamped, variance, status };
}
