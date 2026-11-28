import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { colors, radii, spacing } from '../../theme/tokens';
import type { InclinedPlaneWidgetData, PhysicsForceLayer } from '../../types/chat';

interface InclinedPlaneWidgetProps {
  data: InclinedPlaneWidgetData;
}

const LAYER_LABELS: Record<PhysicsForceLayer, { label: string; color: string }> = {
  gravity: { label: 'mg', color: '#FB7185' },
  normal: { label: 'N', color: colors.physics },
  friction: { label: 'Fтр', color: colors.warning },
  axes: { label: 'OX / OY', color: colors.cs },
};

export function InclinedPlaneWidget({ data }: InclinedPlaneWidgetProps) {
  const has = (layer: PhysicsForceLayer) => data.activeLayers.includes(layer);

  // Geometry for a 30-degree inclined plane in viewBox 0..280 x 0..175
  // Ramp: A(30, 145) -> B(250, 145) -> C(250, 45)
  // Slope angle ~ 24.4 deg for clean readability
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
          fill="rgba(56, 189, 248, 0.08)"
          stroke={colors.border}
          strokeWidth={2}
        />
        <Line
          x1={16}
          y1={146}
          x2={264}
          y2={146}
          stroke={colors.textMuted}
          strokeWidth={1.5}
        />

        {/* Angle arc alpha */}
        <Path
          d="M 74 146 A 48 48 0 0 0 69 127"
          fill="none"
          stroke={colors.physics}
          strokeWidth={1.5}
        />
        <SvgText
          x={82}
          y={139}
          fill={colors.physics}
          fontSize={12}
          fontWeight="600"
        >
          α
        </SvgText>

        {/* Coordinate axes OX / OY */}
        {has('axes') && (
          <G transform={`translate(${cx}, ${cy}) rotate(-24.5)`}>
            {/* OX down the slope */}
            <Line
              x1={-56}
              y1={0}
              x2={64}
              y2={0}
              stroke={colors.cs}
              strokeWidth={1.4}
              strokeDasharray="4,3"
            />
            <Polygon points="-58,0 -51,-3 -51,3" fill={colors.cs} />
            <SvgText
              x={-68}
              y={-5}
              fill={colors.cs}
              fontSize={10}
              fontWeight="700"
            >
              OX
            </SvgText>

            {/* OY perpendicular up */}
            <Line
              x1={0}
              y1={-54}
              x2={0}
              y2={42}
              stroke={colors.cs}
              strokeWidth={1.4}
              strokeDasharray="4,3"
            />
            <Polygon points="0,-56 -3,-49 3,-49" fill={colors.cs} />
            <SvgText
              x={6}
              y={-48}
              fill={colors.cs}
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
            fill={colors.elevated}
            stroke={colors.physics}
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
              stroke="#FB7185"
              strokeWidth={2.4}
            />
            <Polygon
              points={`${cx},${cy + 62} ${cx - 4.5},${cy + 53} ${cx + 4.5},${cy + 53}`}
              fill="#FB7185"
            />
            <SvgText
              x={cx + 7}
              y={cy + 56}
              fill="#FB7185"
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
              stroke={colors.physics}
              strokeWidth={2.4}
            />
            <Polygon points="0,-52 -4.5,-43 4.5,-43" fill={colors.physics} />
            <SvgText
              x={8}
              y={-40}
              fill={colors.physics}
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
              stroke={colors.warning}
              strokeWidth={2.4}
            />
            <Polygon points="50,0 41,-4.5 41,4.5" fill={colors.warning} />
            <SvgText
              x={38}
              y={-8}
              fill={colors.warning}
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
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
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
    color: colors.textSecondary,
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
