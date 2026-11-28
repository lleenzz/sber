import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { colors, radii, spacing } from '../../theme/tokens';
import type { InclinedPlaneWidgetData, PhysicsForceLayer } from '../../types/chat';

interface InclinedPlaneWidgetProps {
  data: InclinedPlaneWidgetData;
}

const VECTOR_COLORS = {
  gravity: '#B45309',
  normal: '#3B6E8C',
  friction: '#6D5B97',
  axes: '#225B43',
} as const;

const LAYER_LABELS: Record<PhysicsForceLayer, { label: string; color: string }> = {
  gravity: { label: 'mg', color: VECTOR_COLORS.gravity },
  normal: { label: 'N', color: VECTOR_COLORS.normal },
  friction: { label: 'Fтр', color: VECTOR_COLORS.friction },
  axes: { label: 'OX / OY', color: VECTOR_COLORS.axes },
};

export function InclinedPlaneWidget({ data }: InclinedPlaneWidgetProps) {
  const has = (layer: PhysicsForceLayer) => data.activeLayers.includes(layer);

  const cx = 148;
  const cy = 78;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Схема сил · Наклонная плоскость</Text>
        <View style={styles.badgesRow}>
          {data.activeLayers.map(layer => {
            const meta = LAYER_LABELS[layer];
            return (
              <View
                key={layer}
                style={[styles.legendPill, { borderColor: meta.color }]}
              >
                <View style={[styles.dot, { backgroundColor: meta.color }]} />
                <Text style={[styles.legendText, { color: meta.color }]}>
                  {meta.label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      <Svg width="100%" height={170} viewBox="0 0 280 175">
        {/* Ground & Ramp */}
        <Polygon
          points="26,146 250,146 250,44"
          fill="#EAF1EC"
          stroke={colors.textPrimary}
          strokeWidth={1.8}
        />
        <Line
          x1={16}
          y1={146}
          x2={264}
          y2={146}
          stroke={colors.textPrimary}
          strokeWidth={1.5}
        />

        {/* Angle arc alpha */}
        <Path
          d="M 74 146 A 48 48 0 0 0 69 127"
          fill="none"
          stroke={VECTOR_COLORS.normal}
          strokeWidth={1.5}
        />
        <SvgText
          x={82}
          y={139}
          fill={VECTOR_COLORS.normal}
          fontSize={12}
          fontWeight="700"
        >
          α
        </SvgText>

        {/* Coordinate axes OX / OY */}
        {has('axes') && (
          <G transform={`translate(${cx}, ${cy}) rotate(-24.5)`}>
            <Line
              x1={-56}
              y1={0}
              x2={64}
              y2={0}
              stroke={VECTOR_COLORS.axes}
              strokeWidth={1.5}
              strokeDasharray="4,3"
            />
            <Polygon points="-58,0 -51,-3 -51,3" fill={VECTOR_COLORS.axes} />
            <SvgText
              x={-68}
              y={-5}
              fill={VECTOR_COLORS.axes}
              fontSize={10}
              fontWeight="700"
            >
              OX
            </SvgText>

            <Line
              x1={0}
              y1={-54}
              x2={0}
              y2={42}
              stroke={VECTOR_COLORS.axes}
              strokeWidth={1.5}
              strokeDasharray="4,3"
            />
            <Polygon points="0,-56 -3,-49 3,-49" fill={VECTOR_COLORS.axes} />
            <SvgText
              x={6}
              y={-48}
              fill={VECTOR_COLORS.axes}
              fontSize={10}
              fontWeight="700"
            >
              OY
            </SvgText>
          </G>
        )}

        {/* Block on the slope */}
        <G transform={`translate(${cx}, ${cy}) rotate(-24.5)`}>
          <Rect
            x={-20}
            y={-15}
            width={40}
            height={28}
            rx={4}
            fill={colors.surface}
            stroke={colors.textPrimary}
            strokeWidth={1.8}
          />
          <SvgText
            x={-5}
            y={4}
            fill={colors.textPrimary}
            fontSize={11}
            fontWeight="700"
          >
            m
          </SvgText>
        </G>

        {/* Gravity mg (straight down) */}
        {has('gravity') && (
          <G>
            <Line
              x1={cx}
              y1={cy}
              x2={cx}
              y2={cy + 58}
              stroke={VECTOR_COLORS.gravity}
              strokeWidth={2.4}
            />
            <Polygon
              points={`${cx},${cy + 62} ${cx - 4.5},${cy + 53} ${cx + 4.5},${cy + 53}`}
              fill={VECTOR_COLORS.gravity}
            />
            <SvgText
              x={cx + 7}
              y={cy + 56}
              fill={VECTOR_COLORS.gravity}
              fontSize={12}
              fontWeight="700"
            >
              mg
            </SvgText>
          </G>
        )}

        {/* Normal force N (perpendicular to slope) */}
        {has('normal') && (
          <G transform={`translate(${cx}, ${cy}) rotate(-24.5)`}>
            <Line
              x1={0}
              y1={0}
              x2={0}
              y2={-48}
              stroke={VECTOR_COLORS.normal}
              strokeWidth={2.4}
            />
            <Polygon points="0,-52 -4.5,-43 4.5,-43" fill={VECTOR_COLORS.normal} />
            <SvgText
              x={8}
              y={-40}
              fill={VECTOR_COLORS.normal}
              fontSize={12}
              fontWeight="700"
            >
              N
            </SvgText>
          </G>
        )}

        {/* Friction force Fтр (up along slope) */}
        {has('friction') && (
          <G transform={`translate(${cx}, ${cy}) rotate(-24.5)`}>
            <Line
              x1={0}
              y1={0}
              x2={46}
              y2={0}
              stroke={VECTOR_COLORS.friction}
              strokeWidth={2.4}
            />
            <Polygon points="50,0 41,-4.5 41,4.5" fill={VECTOR_COLORS.friction} />
            <SvgText
              x={38}
              y={-8}
              fill={VECTOR_COLORS.friction}
              fontSize={11}
              fontWeight="700"
            >
              Fтр
            </SvgText>
          </G>
        )}
      </Svg>

      {data.caption ? <Text style={styles.caption}>{data.caption}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  legendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    backgroundColor: colors.surface,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendText: {
    fontSize: 10,
    fontWeight: '700',
  },
  caption: {
    fontSize: 12,
    color: colors.textSecondary,
  },
});
