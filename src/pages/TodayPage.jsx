import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, Check, ChevronLeft, Clock, Loader2, Plus, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import AppLayout from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import StudentOrderControl from '@/components/attendance/StudentOrderControl';
import { useStudentOrder } from '@/hooks/useStudentOrder';
import { fatherName } from '@/lib/studentOrder';
import { useTodayBoard } from '@/hooks/useTodayBoard';
import { isoDate } from '@/lib/parasha';
import {
  MINUS_REASONS, PLUS_REASONS, bellStatus, countStatuses, dayInfo, formatMinutes, nextStatus,
} from '@/lib/todayScreen';
import { cn } from '@/lib/utils';

const STATUS = {
  present: { label: 'נוכח', icon: Check, cls: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-800' },
  absent: { label: 'נעדר', icon: X, cls: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-900/40 dark:text-red-300 dark:border-red-800' },
  late: { label: 'איחור', icon: Clock, cls: 'bg-yellow-100 text-yellow-900 border-yellow-300 dark:bg-yellow-900/40 dark:text-yellow-300 dark:border-yellow-800' },
};
const UNMARKED = { label: 'סימון', icon: null, cls: 'bg-background text-muted-foreground border-dashed border-border' };

const LONG_PRESS_MS = 450;

/** השעון של המסך: מתעדכן לבד, וגם מיד כשחוזרים לאפליקציה אחרי שהטלפון היה נעול. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 15000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return now;
}

/** הקשה = נקודה אחת. לחיצה ארוכה (או תפריט הקשר במקלדת) = בחירת סיבה. */
function PointButton({ name, onTap, onHold }) {
  const timer = useRef(null);
  const held = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  const hold = () => { if (!held.current) { held.current = true; onHold(); } };
  useEffect(() => cancel, []);
  return (
    <button
      type="button"
      aria-label={`נקודה ל${name}. לחיצה ארוכה לבחירת סיבה`}
      onPointerDown={() => { held.current = false; cancel(); timer.current = setTimeout(hold, LONG_PRESS_MS); }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => { e.preventDefault(); cancel(); hold(); }}
      onClick={() => { if (held.current) { held.current = false; return; } onTap(); }}
      className="w-11 h-11 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center active:bg-primary/25 transition-colors select-none"
      style={{ WebkitTouchCallout: 'none' }}
    >
      <Plus className="w-5 h-5" aria-hidden="true" />
    </button>
  );
}

function StudentRow({ student, label, father, status, points, onCycle, onPoint, onPointMenu }) {
  const current = STATUS[status] || UNMARKED;
  const Icon = current.icon;
  return (
    <li className="flex items-center gap-2 ps-3 pe-2 py-1.5 min-h-[60px]">
      <Link to={`/students/${student.id}`} className="flex-1 min-w-0 min-h-[44px] flex flex-col justify-center select-none">
        <span className="font-semibold text-[15px] leading-tight truncate">{label}</span>
        {father && <span className="text-xs text-muted-foreground truncate">בן {father}</span>}
        {points ? (
          <span className={cn('text-xs font-medium', points > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400')}>
            היום: <span dir="ltr">{points > 0 ? `+${points}` : `−${Math.abs(points)}`}</span>
          </span>
        ) : null}
      </Link>
      <button
        type="button"
        onClick={onCycle}
        aria-label={`נוכחות של ${label}: ${STATUS[status]?.label || 'לא סומן'}. הקשה להחלפה`}
        className={cn('w-[88px] h-11 shrink-0 rounded-full border text-sm font-bold flex items-center justify-center gap-1 transition-colors select-none', current.cls)}
      >
        {Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
        {current.label}
      </button>
      <PointButton name={label} onTap={onPoint} onHold={onPointMenu} />
    </li>
  );
}

function ReasonButton({ label, amount, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'min-h-[44px] px-3 rounded-xl border text-sm font-medium flex items-center gap-2',
        amount > 0
          ? 'border-emerald-300 text-emerald-800 dark:border-emerald-800 dark:text-emerald-300'
          : 'border-red-300 text-red-800 dark:border-red-800 dark:text-red-300'
      )}
    >
      <span dir="ltr" className="font-bold">{amount > 0 ? '+1' : '−1'}</span>
      {label}
    </button>
  );
}

export default function TodayPage() {
  const now = useNow();
  const date = isoDate(now);
  const day = useMemo(() => dayInfo(now), [date]);
  const [reasonFor, setReasonFor] = useState(null);

  const { data: allStudents = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['students'],
    queryFn: () => base44.entities.Student.list(),
  });
  const { data: bells = [] } = useQuery({
    queryKey: ['bells'],
    queryFn: () => base44.entities.BellSchedule.list('time', 50),
  });
  const { attendance, points, addPoints } = useTodayBoard(date);
  const statusOf = (id) => attendance.records[id]?.status;

  const students = useMemo(
    () => allStudents.filter((s) => s.is_active !== false),
    [allStudents]
  );
  const order = useStudentOrder(students);
  const counts = countStatuses(students, statusOf);
  const bell = bellStatus(bells, now);
  const loading = isLoading || attendance.isLoading;
  const failed = (isError && !allStudents.length) || attendance.isError;

  function give(student, amount, reason) {
    setReasonFor(null);
    addPoints(student, amount, reason);
  }

  return (
    <AppLayout>
      <div className="max-w-2xl mx-auto p-3 space-y-3" dir="rtl">
        <section className="rounded-2xl bg-slate-800 text-white p-4 dark:bg-slate-900 dark:border dark:border-slate-700">
          <p className="text-sm text-slate-300">
            {day.weekday} · {now.toLocaleDateString('he-IL')}
          </p>
          <h1 className="text-2xl font-bold leading-snug">{day.hebrewDate}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-sm text-slate-300">
            {day.parasha && <span>פרשת {day.parasha}</span>}
            {day.holidays.map((h) => (
              <span key={h} className="rounded-full bg-amber-300 text-slate-900 px-2.5 py-0.5 text-xs font-bold">{h}</span>
            ))}
          </div>
          <Link to="/bell-schedule" className="mt-3 pt-3 border-t border-white/15 flex items-center gap-3 min-h-[44px]">
            <Bell className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-0">
              <span className="block font-bold truncate">
                {bell.next ? bell.next.name : bell.hasBells ? 'אין עוד צלצולים היום' : 'אין צלצולים מוגדרים להיום'}
              </span>
              {bell.last && <span className="block text-xs text-slate-300 truncate">קודם: {bell.last.time} {bell.last.name}</span>}
            </span>
            {bell.next
              ? (
                <span className="shrink-0 text-left">
                  <span className="block text-amber-300 font-bold">בעוד {formatMinutes(bell.minutesToNext)}</span>
                  <span className="block text-xs text-slate-300 tabular-nums">{bell.next.time}</span>
                </span>
              )
              : <ChevronLeft className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />}
          </Link>
        </section>

        {loading ? (
          <div className="py-16 flex justify-center" role="status" aria-label="טוען">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : failed ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-sm text-muted-foreground">לא הצלחנו לטעון את הכיתה. בדקו את החיבור ונסו שוב.</p>
            <Button variant="outline" onClick={() => { refetch(); attendance.refetch(); }}>ניסיון נוסף</Button>
          </div>
        ) : students.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-sm text-muted-foreground">אין עדיין תלמידים בכיתה.</p>
            <Button asChild><Link to="/students">הוספת תלמידים</Link></Button>
          </div>
        ) : (
          <>
            <section className="flex items-center gap-4 px-1" aria-label="סיכום נוכחות">
              {[['present', 'נוכחים'], ['absent', 'נעדרים'], ['late', 'איחורים']].map(([key, label]) => (
                <div key={key} className="text-center">
                  <p className="text-2xl font-bold tabular-nums leading-none">{counts[key]}</p>
                  <p className="text-xs text-muted-foreground mt-1">{label}</p>
                </div>
              ))}
              <div className="flex-1 flex justify-end">
                {counts.unmarked > 0 ? (
                  <Button className="h-11 gap-1.5" onClick={() => attendance.markMany(students.map((s) => s.id), 'present')}>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    {counts.unmarked === students.length ? 'כולם נוכחים' : `השאר נוכחים (${counts.unmarked})`}
                  </Button>
                ) : (
                  <span className="flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    <Check className="w-4 h-4" aria-hidden="true" /> כולם סומנו
                  </span>
                )}
              </div>
            </section>

            <p className="text-xs text-muted-foreground px-1">
              הקשה על הסטטוס מחליפה אותו. + נותן נקודה, ולחיצה ארוכה עליו פותחת בחירת סיבה.
            </p>

            <StudentOrderControl order={order} />

            <ul className="bg-card border border-border rounded-2xl divide-y divide-border/60">
              {order.rows.map(({ student: s, label }) => (
                <StudentRow
                  key={s.id}
                  student={s}
                  label={label}
                  father={order.by === 'father' ? fatherName(s) : ''}
                  status={statusOf(s.id)}
                  points={points[s.id]}
                  onCycle={() => attendance.mark(s.id, { status: nextStatus(statusOf(s.id)) })}
                  onPoint={() => give(s, 1, PLUS_REASONS[0])}
                  onPointMenu={() => { toast.dismiss(); setReasonFor(s); }}
                />
              ))}
            </ul>

            <Button variant="ghost" asChild className="w-full h-11">
              <Link to="/attendance">ימים קודמים והצדקת חיסורים</Link>
            </Button>
          </>
        )}
      </div>

      <Drawer open={!!reasonFor} onOpenChange={(open) => { if (!open) setReasonFor(null); }}>
        <DrawerContent dir="rtl">
          <DrawerHeader className="text-right">
            <DrawerTitle>נקודה ל{reasonFor?.name}</DrawerTitle>
            <DrawerDescription>בחרו סיבה</DrawerDescription>
          </DrawerHeader>
          <div className="px-4 space-y-3" style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}>
            <div className="flex flex-wrap gap-2">
              {PLUS_REASONS.map((r) => <ReasonButton key={r} label={r} amount={1} onClick={() => give(reasonFor, 1, r)} />)}
            </div>
            <div className="flex flex-wrap gap-2">
              {MINUS_REASONS.map((r) => <ReasonButton key={r} label={r} amount={-1} onClick={() => give(reasonFor, -1, r)} />)}
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </AppLayout>
  );
}
