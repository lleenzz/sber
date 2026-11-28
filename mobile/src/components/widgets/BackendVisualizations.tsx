import React, { useMemo, useState } from 'react';
import {
  type LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path, Polygon, Polyline } from 'react-native-svg';
import { colors, radii, spacing } from '../../theme/tokens';
import type {
  DiagramVisualizationData,
  GraphVisualizationData,
  TableVisualizationData,
} from '../../types/chat';
import { formatMathString } from '../RichMathText';
import { compileSafeMathExpression } from './safeMathEval';

const SERIES_PALETTE = [
  colors.primary,
  colors.blueText,
  colors.lavenderText,
  colors.sandText,
];

export function TableVisualization({
  widget,
}: {
  widget: TableVisualizationData;
}) {
  const { columns, rows } = widget.data;
  const colCount = Math.max(
    columns.length,
    ...rows.map(r => r.length),
    1,
  );
  const normalizedCols = Array.from({ length: colCount }, (_, i) =>
    columns[i] !== undefined ? columns[i] : `Столбец ${i + 1}`,
  );
  const colWidth = colCount <= 2 ? 128 : 110;

  return (
    <View style={styles.card}>
      {widget.title ? (
        <Text style={styles.cardTitle}>{formatMathString(widget.title)}</Text>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tableScrollContent}
      >
        <View style={styles.tableBox}>
          <View style={styles.tableHeaderRow}>
            {normalizedCols.map((col, idx) => (
              <View
                key={`col_${idx}`}
                style={[
                  styles.tableCell,
                  { width: colWidth },
                  idx > 0 && styles.tableCellBorderLeft,
                ]}
              >
                <Text style={styles.tableHeaderText}>
                  {formatMathString(col)}
                </Text>
              </View>
            ))}
          </View>

          {rows.map((row, rIdx) => (
            <View
              key={`row_${rIdx}`}
              style={[
                styles.tableRow,
                rIdx % 2 === 1 && styles.tableRowAlt,
              ]}
            >
              {normalizedCols.map((_, cIdx) => (
                <View
                  key={`cell_${rIdx}_${cIdx}`}
                  style={[
                    styles.tableCell,
                    { width: colWidth },
                    cIdx > 0 && styles.tableCellBorderLeft,
                  ]}
                >
                  <Text style={styles.tableCellText}>
                    {formatMathString(row[cIdx] ?? '')}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

interface PositionedNode {
  id: string;
  label: string;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

function clipSegmentToBox(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  halfW: number,
  halfH: number,
): { x: number; y: number } {
  const dx = bx - ax;
  const dy = by - ay;
  if (dx === 0 && dy === 0) return { x: bx, y: by };
  const scaleX = dx !== 0 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const scaleY = dy !== 0 ? halfH / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const t = Math.min(scaleX, scaleY, 1);
  return { x: bx - dx * t, y: by - dy * t };
}

export function DiagramVisualization({
  widget,
}: {
  widget: DiagramVisualizationData;
}) {
  const [canvasWidth, setCanvasWidth] = useState(250);
  const { nodes, edges } = widget.data;

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - canvasWidth) > 1) {
      setCanvasWidth(w);
    }
  };

  const { positioned, nodeMap, canvasHeight } = useMemo(() => {
    const inDegree = new Map<string, number>();
    const adj = new Map<string, string[]>();
    for (const node of nodes) {
      inDegree.set(node.id, 0);
      adj.set(node.id, []);
    }
    for (const edge of edges) {
      if (edge.source !== edge.target && adj.has(edge.source) && inDegree.has(edge.target)) {
        adj.get(edge.source)?.push(edge.target);
        inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
      }
    }

    const levelMap = new Map<string, number>();
    const queue: string[] = [];
    for (const node of nodes) {
      if ((inDegree.get(node.id) ?? 0) === 0) {
        levelMap.set(node.id, 0);
        queue.push(node.id);
      }
    }
    if (queue.length === 0 && nodes.length > 0) {
      levelMap.set(nodes[0].id, 0);
      queue.push(nodes[0].id);
    }

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const currLvl = levelMap.get(curr) ?? 0;
      for (const nxt of adj.get(curr) ?? []) {
        const nextLvl = currLvl + 1;
        if (!levelMap.has(nxt) || (levelMap.get(nxt) ?? 0) < nextLvl) {
          if (nextLvl <= nodes.length) {
            levelMap.set(nxt, nextLvl);
            queue.push(nxt);
          }
        }
      }
    }

    // Assign any unvisited nodes (disconnected cycles)
    let fallbackLvl = 0;
    for (const node of nodes) {
      if (!levelMap.has(node.id)) {
        levelMap.set(node.id, fallbackLvl);
        fallbackLvl += 1;
      }
    }

    // Group into rows (max 2 nodes per row for crisp mobile fit)
    const byLevel = new Map<number, typeof nodes>();
    for (const node of nodes) {
      const lvl = levelMap.get(node.id) ?? 0;
      const arr = byLevel.get(lvl) ?? [];
      arr.push(node);
      byLevel.set(lvl, arr);
    }

    const sortedLevels = Array.from(byLevel.keys()).sort((a, b) => a - b);
    const rows: (typeof nodes)[] = [];
    for (const lvl of sortedLevels) {
      const group = byLevel.get(lvl) ?? [];
      for (let i = 0; i < group.length; i += 2) {
        rows.push(group.slice(i, i + 2));
      }
    }

    const rowHeight = 76;
    const nodeHeight = 40;
    const items: PositionedNode[] = [];
    const map = new Map<string, PositionedNode>();

    rows.forEach((rowNodes, rowIdx) => {
      const count = rowNodes.length;
      const maxSingle = Math.min(180, canvasWidth - 16);
      const maxDouble = Math.max(96, Math.floor((canvasWidth - 28) / 2));
      const nodeW = count === 1 ? maxSingle : maxDouble;
      const cy = rowIdx * rowHeight + nodeHeight / 2 + 12;

      rowNodes.forEach((node, colIdx) => {
        const cx =
          count === 1
            ? canvasWidth / 2
            : colIdx === 0
              ? canvasWidth * 0.27
              : canvasWidth * 0.73;
        const p: PositionedNode = {
          id: node.id,
          label: node.label,
          cx,
          cy,
          width: nodeW,
          height: nodeHeight,
        };
        items.push(p);
        map.set(node.id, p);
      });
    });

    const totalH = Math.max(76, rows.length * rowHeight + 8);
    return { positioned: items, nodeMap: map, canvasHeight: totalH };
  }, [canvasWidth, edges, nodes]);

  return (
    <View style={styles.card}>
      {widget.title ? (
        <Text style={styles.cardTitle}>{formatMathString(widget.title)}</Text>
      ) : null}

      <View
        style={[styles.diagramCanvas, { height: canvasHeight }]}
        onLayout={handleLayout}
      >
        <Svg
          width={canvasWidth}
          height={canvasHeight}
          style={StyleSheet.absoluteFill}
        >
          {edges.map((edge, idx) => {
            const src = nodeMap.get(edge.source);
            const dst = nodeMap.get(edge.target);
            if (!src || !dst || src.id === dst.id) return null;

            const end = clipSegmentToBox(
              src.cx,
              src.cy,
              dst.cx,
              dst.cy,
              dst.width / 2 + 4,
              dst.height / 2 + 4,
            );
            const start = clipSegmentToBox(
              dst.cx,
              dst.cy,
              src.cx,
              src.cy,
              src.width / 2 + 2,
              src.height / 2 + 2,
            );

            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;

            // Gentle curve when connecting across same row or horizontally shifted
            const sameRow = Math.abs(src.cy - dst.cy) < 4;
            const curveOffset = sameRow ? -18 : 0;
            const ctrlX = (start.x + end.x) / 2 - uy * curveOffset;
            const ctrlY = (start.y + end.y) / 2 + ux * curveOffset;

            const arrowLen = 7;
            const arrowWidth = 4;
            const tipX = end.x;
            const tipY = end.y;
            const baseX = tipX - ux * arrowLen;
            const baseY = tipY - uy * arrowLen;
            const leftX = baseX - uy * arrowWidth;
            const leftY = baseY + ux * arrowWidth;
            const rightX = baseX + uy * arrowWidth;
            const rightY = baseY - ux * arrowWidth;

            return (
              <React.Fragment key={`edge_${edge.source}_${edge.target}_${idx}`}>
                <Path
                  d={`M ${start.x} ${start.y} Q ${ctrlX} ${ctrlY} ${end.x} ${end.y}`}
                  stroke={colors.progressFill}
                  strokeWidth={1.8}
                  fill="none"
                />
                {edge.directed !== false ? (
                  <Polygon
                    points={`${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}`}
                    fill={colors.primary}
                  />
                ) : null}
              </React.Fragment>
            );
          })}
        </Svg>

        {edges.map((edge, idx) => {
          if (!edge.label) return null;
          const src = nodeMap.get(edge.source);
          const dst = nodeMap.get(edge.target);
          if (!src || !dst || src.id === dst.id) return null;
          const sameRow = Math.abs(src.cy - dst.cy) < 4;
          const midX = (src.cx + dst.cx) / 2;
          const midY = (src.cy + dst.cy) / 2 + (sameRow ? -14 : 0);

          return (
            <View
              key={`lbl_${idx}`}
              style={[
                styles.edgeLabelPill,
                {
                  left: Math.max(4, Math.min(canvasWidth - 94, midX - 42)),
                  top: Math.max(2, midY - 10),
                },
              ]}
            >
              <Text style={styles.edgeLabelText} numberOfLines={1}>
                {formatMathString(edge.label)}
              </Text>
            </View>
          );
        })}

        {positioned.map(node => (
          <View
            key={node.id}
            style={[
              styles.diagramNode,
              {
                left: node.cx - node.width / 2,
                top: node.cy - node.height / 2,
                width: node.width,
                height: node.height,
              },
            ]}
          >
            <Text style={styles.diagramNodeText} numberOfLines={2}>
              {formatMathString(node.label)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function formatTick(val: number): string {
  if (Math.abs(val) < 1e-9) return '0';
  if (Math.abs(val) >= 1000 || (Math.abs(val) > 0 && Math.abs(val) < 0.01)) {
    return val.toExponential(1);
  }
  return Number(val.toFixed(2)).toString();
}

export function GraphVisualization({
  widget,
}: {
  widget: GraphVisualizationData;
}) {
  const [chartWidth, setChartWidth] = useState(250);
  const chartHeight = 168;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 26;

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - chartWidth) > 1) {
      setChartWidth(w);
    }
  };

  const {
    sampledFunctions,
    seriesList,
    xMin,
    xMax,
    yMin,
    yMax,
  } = useMemo(() => {
    const sList = widget.data.series ?? [];
    const fList = widget.data.functions ?? [];

    const fnCurves: Array<{
      label?: string;
      segments: Array<Array<[number, number]>>;
    }> = [];

    const allX: number[] = [];
    const allY: number[] = [];

    for (const s of sList) {
      for (const [px, py] of s.points) {
        allX.push(px);
        allY.push(py);
      }
    }

    for (const fn of fList) {
      const evaluator = compileSafeMathExpression(fn.expression);
      if (!evaluator) continue;
      const steps = 64;
      const segments: Array<Array<[number, number]>> = [];
      let currentSeg: Array<[number, number]> = [];
      let prevY: number | null = null;

      for (let i = 0; i <= steps; i++) {
        const x = fn.x_min + ((fn.x_max - fn.x_min) * i) / steps;
        const y = evaluator(x);
        if (
          y === null ||
          Math.abs(y) > 1e6 ||
          (prevY !== null && Math.abs(y - prevY) > 100 && Math.sign(y) !== Math.sign(prevY))
        ) {
          if (currentSeg.length > 1) segments.push(currentSeg);
          currentSeg = [];
          prevY = null;
          if (y !== null && Math.abs(y) <= 1e6) {
            currentSeg.push([x, y]);
            prevY = y;
            allX.push(x);
            allY.push(y);
          }
          continue;
        }
        currentSeg.push([x, y]);
        prevY = y;
        allX.push(x);
        allY.push(y);
      }
      if (currentSeg.length > 0) {
        segments.push(currentSeg);
      }
      if (segments.length > 0) {
        fnCurves.push({ label: fn.label ?? fn.expression, segments });
      }
    }

    let rawXMin = allX.length > 0 ? Math.min(...allX) : -1;
    let rawXMax = allX.length > 0 ? Math.max(...allX) : 1;
    let rawYMin = allY.length > 0 ? Math.min(...allY) : -1;
    let rawYMax = allY.length > 0 ? Math.max(...allY) : 1;

    if (rawXMin === rawXMax) {
      rawXMin -= 1;
      rawXMax += 1;
    }
    if (rawYMin === rawYMax) {
      rawYMin -= 1;
      rawYMax += 1;
    }

    const xPad = (rawXMax - rawXMin) * 0.08;
    const yPad = (rawYMax - rawYMin) * 0.12;

    return {
      sampledFunctions: fnCurves,
      seriesList: sList,
      xMin: rawXMin - xPad,
      xMax: rawXMax + xPad,
      yMin: rawYMin - yPad,
      yMax: rawYMax + yPad,
    };
  }, [widget.data.functions, widget.data.series]);

  const plotW = Math.max(40, chartWidth - padLeft - padRight);
  const plotH = Math.max(40, chartHeight - padTop - padBottom);

  const toPxX = (x: number) => padLeft + ((x - xMin) / (xMax - xMin)) * plotW;
  const toPxY = (y: number) =>
    padTop + plotH - ((y - yMin) / (yMax - yMin)) * plotH;

  const xZeroInBounds = xMin <= 0 && xMax >= 0;
  const yZeroInBounds = yMin <= 0 && yMax >= 0;
  const xZeroPx = toPxX(0);
  const yZeroPx = toPxY(0);

  const legendItems: Array<{ label: string; color: string }> = [
    ...seriesList.map((s, idx) => ({
      label: s.label ?? `Точки ${idx + 1}`,
      color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
    })),
    ...sampledFunctions.map((fn, idx) => ({
      label: fn.label ?? `График ${idx + 1}`,
      color:
        SERIES_PALETTE[(seriesList.length + idx) % SERIES_PALETTE.length],
    })),
  ];

  return (
    <View style={styles.card}>
      {widget.title ? (
        <Text style={styles.cardTitle}>{formatMathString(widget.title)}</Text>
      ) : null}

      <View style={styles.graphBox} onLayout={handleLayout}>
        <Svg width={chartWidth} height={chartHeight}>
          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
            const gx = padLeft + t * plotW;
            const gy = padTop + t * plotH;
            return (
              <React.Fragment key={`grid_${idx}`}>
                <Line
                  x1={gx}
                  y1={padTop}
                  x2={gx}
                  y2={padTop + plotH}
                  stroke={colors.border}
                  strokeWidth={1}
                />
                <Line
                  x1={padLeft}
                  y1={gy}
                  x2={padLeft + plotW}
                  y2={gy}
                  stroke={colors.border}
                  strokeWidth={1}
                />
              </React.Fragment>
            );
          })}

          {/* Coordinate axes if zero inside bounds */}
          {xZeroInBounds ? (
            <Line
              x1={xZeroPx}
              y1={padTop}
              x2={xZeroPx}
              y2={padTop + plotH}
              stroke={colors.textMuted}
              strokeWidth={1.4}
            />
          ) : null}
          {yZeroInBounds ? (
            <Line
              x1={padLeft}
              y1={yZeroPx}
              x2={padLeft + plotW}
              y2={yZeroPx}
              stroke={colors.textMuted}
              strokeWidth={1.4}
            />
          ) : null}

          {/* Function curves */}
          {sampledFunctions.map((fn, fnIdx) => {
            const color =
              SERIES_PALETTE[
                (seriesList.length + fnIdx) % SERIES_PALETTE.length
              ];
            return fn.segments.map((seg, segIdx) => (
              <Polyline
                key={`fn_${fnIdx}_${segIdx}`}
                points={seg
                  .map(([px, py]) => `${toPxX(px)},${toPxY(py)}`)
                  .join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={2.2}
              />
            ));
          })}

          {/* Point series */}
          {seriesList.map((series, sIdx) => {
            const color = SERIES_PALETTE[sIdx % SERIES_PALETTE.length];
            const ptsStr = series.points
              .map(([px, py]) => `${toPxX(px)},${toPxY(py)}`)
              .join(' ');
            return (
              <React.Fragment key={`ser_${sIdx}`}>
                {series.connect_points && series.points.length > 1 ? (
                  <Polyline
                    points={ptsStr}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                  />
                ) : null}
                {series.points.map(([px, py], pIdx) => (
                  <Circle
                    key={`pt_${sIdx}_${pIdx}`}
                    cx={toPxX(px)}
                    cy={toPxY(py)}
                    r={4}
                    fill={colors.surface}
                    stroke={color}
                    strokeWidth={2}
                  />
                ))}
              </React.Fragment>
            );
          })}
        </Svg>

        {/* Axis min/max & labels */}
        <Text style={[styles.axisTick, { left: 2, top: padTop - 4 }]}>
          {formatTick(yMax)}
        </Text>
        <Text style={[styles.axisTick, { left: 2, top: padTop + plotH - 8 }]}>
          {formatTick(yMin)}
        </Text>
        <Text
          style={[
            styles.axisTick,
            { left: padLeft, top: padTop + plotH + 6 },
          ]}
        >
          {formatTick(xMin)}
        </Text>
        <Text
          style={[
            styles.axisTick,
            { right: padRight, top: padTop + plotH + 6 },
          ]}
        >
          {formatTick(xMax)}
        </Text>
        {widget.data.y_label ? (
          <Text style={[styles.axisTitle, { left: padLeft + 4, top: 0 }]}>
            {widget.data.y_label}
          </Text>
        ) : null}
        {widget.data.x_label ? (
          <Text
            style={[
              styles.axisTitle,
              { left: padLeft + plotW / 2 - 12, top: padTop + plotH + 6 },
            ]}
          >
            {widget.data.x_label}
          </Text>
        ) : null}
      </View>

      {legendItems.length > 0 ? (
        <View style={styles.legendRow}>
          {legendItems.map((item, idx) => (
            <View key={`lg_${idx}`} style={styles.legendItem}>
              <View
                style={[styles.legendDot, { backgroundColor: item.color }]}
              />
              <Text style={styles.legendText}>{formatMathString(item.label)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: spacing.xs,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  tableScrollContent: {
    flexGrow: 1,
  },
  tableBox: {
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: colors.mintBg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableRowAlt: {
    backgroundColor: colors.surfaceSubtle,
  },
  tableCell: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    justifyContent: 'center',
  },
  tableCellBorderLeft: {
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  tableHeaderText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  tableCellText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textPrimary,
  },
  diagramCanvas: {
    position: 'relative',
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  diagramNode: {
    position: 'absolute',
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderColor: colors.progressFill,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diagramNodeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  edgeLabelPill: {
    position: 'absolute',
    width: 84,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  edgeLabelText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  graphBox: {
    position: 'relative',
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingTop: 4,
  },
  axisTick: {
    position: 'absolute',
    fontSize: 9.5,
    fontWeight: '600',
    color: colors.textMuted,
  },
  axisTitle: {
    position: 'absolute',
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
});
