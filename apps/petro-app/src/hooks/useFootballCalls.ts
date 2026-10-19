import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeFootballCalls, type FootballCallEvent } from '@/utils/footballCalls';

/**
 * يستمع لنداءات الكورة ما دام المستخدم مسجَّلاً (النداء بلا حساب لا معنى له).
 * المعالج يُحفظ في ref فلا يُعاد التسجيل عند كل رسم.
 */
export function useFootballCalls(onCall: (e: FootballCallEvent) => void) {
  const { user } = useAuth();
  const ref = useRef(onCall);
  ref.current = onCall;
  const uid = user?.id;
  useEffect(() => {
    if (!uid) return;
    let off: (() => void) | null = null;
    let dead = false;
    subscribeFootballCalls((e) => ref.current(e)).then((fn) => { if (dead) fn(); else off = fn; });
    return () => { dead = true; off?.(); };
  }, [uid]);
}
