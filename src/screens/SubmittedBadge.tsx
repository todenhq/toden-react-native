import React from 'react';
import { View } from 'react-native';

import { CapturedTickBadge, useCapturedTickPop } from '../components/viewfinder/CapturedTick';
import { radius } from '../config/theme';

/** The terminal screens' 88px circular badge: a tinted disc with a 2px ring,
 *  holding the outcome icon. Shared by the submitted and result screens. */
export function Badge({ bg, border, children }: { bg: string; border: string; children: React.ReactNode }): React.ReactElement {
  return (
    <View
      style={{
        width: 88,
        height: 88,
        borderRadius: radius.full,
        backgroundColor: bg,
        borderWidth: 2,
        borderColor: border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </View>
  );
}

/**
 * A terminal screen's success: the solid tick the steps use (CapturedTickBadge)
 * at the terminal screens' 88, so a passed check's tick runs straight into it
 * (user, 2026-12-11). Its own pop is its entrance. Declined and neutral keep
 * the soft ringed Badge above.
 */
export function SuccessTick(): React.ReactElement {
  const { shown, reduceMotion } = useCapturedTickPop();
  return <CapturedTickBadge shown={shown} reduceMotion={reduceMotion} size={88} />;
}
