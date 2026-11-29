import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { closeRequest } from '../lib/leaveConfirm';
import { LeaveConfirmSheet } from './LeaveConfirmSheet';
import { createExitQueue } from './viewfinder/photoMode';

// ---------------------------------------------------------------------------
// Asking "Leave verification?" before a close (lib/leaveConfirm.ts).
//
// The flow says whether to ask for the screen on show (LeaveAskContext), and
// each place that can close it guards its own close: the sheet header's X and
// the Modal's back or swipe (VerificationFlow), and a full-screen camera's X
// (PhotoCamera). The camera is its own Modal, and iOS presents a sheet only
// from the top one, so its question opens INSIDE it: Keep going returns to
// the camera as it was, still running.
// ---------------------------------------------------------------------------

export interface LeaveAsk {
  /** Closing asks first on the screen on show. */
  asks: boolean;
  /** Their progress is saved and they can come back to finish. */
  resumable: boolean;
}

export const LeaveAskContext = createContext<LeaveAsk>({ asks: false, resumable: false });

/**
 * The flow's "Leave verification?" is up, or was answered with Leave and the
 * flow is closing. The liveness step stops everything timed while it is
 * (liveness/questionPause.ts), so someone who stops to answer does not come
 * back to a timed-out check, and a Leave records no failed attempt.
 */
export const LeaveQuestionOpenContext = createContext(false);

export interface LeaveGuard {
  /** Close, asking first where the flow says so; null when `leave` is null. */
  request: (() => void) | null;
  /** The question, to render where the close lives (null when it never asks). */
  sheet: React.ReactElement | null;
  /** It is up, or was answered with Leave: what is timed underneath stays stopped. */
  open: boolean;
}

/** Guards `leave` with the question, as the flow's LeaveAskContext says. */
export function useLeaveGuard(leave: (() => void) | null): LeaveGuard {
  return useLeaveGuardWith(useContext(LeaveAskContext), leave);
}

/** The same, for the flow itself, which provides the context. */
export function useLeaveGuardWith(ask: LeaveAsk, leave: (() => void) | null): LeaveGuard {
  const [asking, setAsking] = useState(false);
  // Answered with Leave: the flow is closing, and nothing underneath may start
  // again on its way out.
  const [leaving, setLeaving] = useState(false);
  // iOS will not take the flow down while this sheet is still leaving, so
  // Leave runs once the sheet has gone (as the photo camera's exits do).
  const exits = useRef(createExitQueue(Platform.OS === 'ios')).current;
  // Leave closes once, however quickly it is pressed again.
  const left = useRef(false);
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  const request = useCallback(() => {
    const next = closeRequest({ closable: leaveRef.current != null, asks: ask.asks, asking });
    if (next === 'ask') {
      left.current = false;
      setLeaving(false);
      setAsking(true);
    } else if (next === 'leave') leaveRef.current?.();
  }, [ask.asks, asking]);

  const confirm = useCallback(() => {
    if (left.current) return;
    left.current = true;
    setLeaving(true);
    exits.leave(
      () => setAsking(false),
      () => leaveRef.current?.(),
    );
  }, [exits]);

  return {
    open: asking || leaving,
    request: leave ? request : null,
    sheet:
      leave && ask.asks ? (
        <LeaveConfirmSheet
          visible={asking}
          resumable={ask.resumable}
          onStay={() => setAsking(false)}
          onLeave={confirm}
          onDismiss={exits.dismissed}
        />
      ) : null,
  };
}
