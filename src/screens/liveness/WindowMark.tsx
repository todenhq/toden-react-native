import React from 'react';
import Svg, { G, Path, Rect } from 'react-native-svg';

import type { Size } from '../../lib/livenessCutout';
import {
  WINDOW_MARK,
  WINDOW_MARK_EDGE,
  WINDOW_MARK_LIGHT,
  WINDOW_MARK_SOLID,
  windowMarkPlacement,
} from '../../lib/windowMark';
import { StyleAbsFill } from './constants';
import { useFlowState } from '../../components/runtime';
import { needsProcessorDisclosure } from '../../lib/trust-attribution';

/**
 * The Toden mark as glass over the face (lib/windowMark.ts). Drawn inside the
 * window's own clipped view, which cuts it off at the window's edge.
 */
export function WindowMark({ window }: { window: Size }): React.ReactElement | null {
  // Not on a white-label flow, whose attribution is the organisation's own
  // (user, 2026-12-02): the same rule that puts their logo, never Toden's
  // mark, on the consent screen (ConsentEmblem).
  const whiteLabel = needsProcessorDisclosure(useFlowState((s) => s.serverConfig.branding?.trustAttribution));
  const { x, y, size } = windowMarkPlacement(window);
  if (whiteLabel) return null;
  const { bar } = WINDOW_MARK;
  // The edge stays one point wide whatever the scale.
  const edge = 100 / size;
  return (
    <Svg
      pointerEvents="none"
      style={StyleAbsFill}
      width={window.width}
      height={window.height}
      viewBox={`0 0 ${window.width} ${window.height}`}
      testID="liveness-window-mark"
    >
      <G transform={`translate(${x} ${y}) scale(${size / 100})`} stroke={WINDOW_MARK_EDGE} strokeWidth={edge}>
        <Rect x={bar.x} y={bar.y} width={bar.width} height={bar.height} rx={bar.radius} fill={WINDOW_MARK_SOLID} />
        <Path d={WINDOW_MARK.left} fill={WINDOW_MARK_SOLID} />
        <Path d={WINDOW_MARK.right} fill={WINDOW_MARK_LIGHT} />
      </G>
    </Svg>
  );
}
