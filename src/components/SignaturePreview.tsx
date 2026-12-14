import React from 'react';
import { Image, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { PREVIEW_TILE, previewFrame, strokePath, type SignatureDrawing } from '../lib/signature';

// The signature that was just kept, drawn small: dark ink on a white tile, in
// both themes, like the pad it came from. Fitted to the ink rather than to the
// pad, so a small signature in one corner still fills the tile.
//
// A resumed session has no drawing, only the saved picture of it (a PNG,
// fetched by SignedSignatureRow): `uri` draws that on the same tile, fitted
// inside it.
//
// MIRRORS the web SDK's SignaturePreview and the Flutter one.

export function SignaturePreview({
  drawing = null,
  uri = null,
  label,
}: {
  drawing?: SignatureDrawing | null;
  /** The saved signature's picture, where there is no drawing. */
  uri?: string | null;
  label: string;
}): React.ReactElement {
  const frame = drawing ? previewFrame(drawing.strokes) : null;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{
        width: PREVIEW_TILE.width,
        height: PREVIEW_TILE.height,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#D4D4D4',
        backgroundColor: '#FFFFFF',
        overflow: 'hidden',
      }}
    >
      {drawing && frame ? (
        <Svg width="100%" height="100%" viewBox={frame.viewBox} preserveAspectRatio="xMidYMid meet">
          {drawing.strokes.map((stroke, i) => (
            <Path
              key={i}
              d={strokePath(stroke)}
              stroke="#111111"
              strokeWidth={frame.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </Svg>
      ) : uri ? (
        <Image
          source={{ uri }}
          resizeMode="contain"
          style={{ flex: 1, margin: PREVIEW_TILE.padding / 2 }}
        />
      ) : null}
    </View>
  );
}
