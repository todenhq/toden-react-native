import React from 'react';
import { View } from 'react-native';

import { SIDE_MARGIN, TOP_BAR_HEIGHT } from '../capture/immersiveLayout';
import { BackButton, CloseButton } from './viewfinder/ImmersiveControls';

// ---------------------------------------------------------------------------
// Back and close for a step that has the whole sheet (the full-screen liveness
// camera), which has no header to hold them.
//
// The document camera's own buttons (viewfinder/ImmersiveControls; user,
// 2026-12-02): 44pt circles of its dark glass with white glyphs, the same
// margin from the edges, so the two cameras have one set of controls. They
// were solid discs in the flow's colours.
// ---------------------------------------------------------------------------

export function ImmersiveSheetControls({
  top,
  onBack,
  onClose,
}: {
  top: number;
  onBack?: () => void;
  onClose?: () => void;
}): React.ReactElement {
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top, left: 0, right: 0, height: TOP_BAR_HEIGHT, zIndex: 10, elevation: 10 }}
    >
      {onBack ? (
        <View style={{ position: 'absolute', left: SIDE_MARGIN, top: 0 }}>
          <BackButton onPress={onBack} />
        </View>
      ) : null}
      {onClose ? (
        <View style={{ position: 'absolute', right: SIDE_MARGIN, top: 0 }}>
          <CloseButton onPress={onClose} />
        </View>
      ) : null}
    </View>
  );
}
