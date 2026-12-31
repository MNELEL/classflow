import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Check, X, Clock, ChevronRight, ChevronLeft, Search, BadgeCheck } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { formatDateLong } from '@/lib/formatDate';
import StudentOrderControl from '@/components/attendance/StudentOrderControl';
import { useStudentOrder } from '@/hooks/useStudentOrder';
import { fatherName } from '@/lib/studentOrder';
import { useDayAttendance } from '@/hooks/useDayAttendance';

const STATUS_CONFIG = {
  present: { label: 'נוכח', icon: Check, color: 'bg-emerald-500 hover:bg-emerald-600 text-white', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' },
  absent:  { label: 'נעדר', icon: X,     color: 'bg-red-500 hover:bg-red-600 text-white',     badge: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' },
  late:    { label: 'איחור', icon: Clock, color: 'bg-yellow-400 hover:bg-yellow-500 text-white', badge: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-600' },
};

function todayStr() {
  return format(new Date(), 'yyyy-MM-dd');
}

export default function AttendanceManager({ students }) {
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [search, setSearch] = useState('');
  const [justifyTarget, setJustifyTarget] = useState(null); // { studentId, studentName, status }
  const [justifyReason, setJustifyReason] = useState('');

  const { records, mark, markMany, isMissing } = useDayAttendance(selectedDate);

  const activeStudents = useMemo(() => students.filter(s => s.is_active !== false), [students]);
  const order = useStudentOrder(activeStudents);
  const filtered = order.rows.filter(({ student, label }) => student.name.includes(search) || label.includes(search));

  const dayRecords = Object.values(records);
  const getRecord = (studentId) => records[studentId];
  const getStatus = (studentId) => getRecord(studentId)?.status;

  // Count for the selected day
  const presentCount = dayRecords.filter(a => a.status === 'present').length;
  const absentCount = dayRecords.filter(a => a.status === 'absent').length;
  const lateCount = dayRecords.filter(a => a.status === 'late').length;

  async function markAll(status) {
    const saved = await markMany(activeStudents.map(s => s.id), status, { overwrite: true });
    if (saved) toast.success(`כל התלמידים סומנו כ"${STATUS_CONFIG[status].label}"`);
  }

  function prevDay() {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    setSelectedDate(format(d, 'yyyy-MM-dd'));
  }
  function nextDay() {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 1);
    setSelectedDate(format(d, 'yyyy-MM-dd'));
  }

  return (
    <div className="space-y-4">
      {/* Date navigator */}
      <div className="flex items-center justify-between bg-card border border-border rounded-xl px-4 py-3">
        <button onClick={prevDay} className="p-1 hover:bg-accent rounded-lg transition-colors">
          <ChevronRight className="w-5 h-5" />
        </button>
        <div className="text-center">
          <p className="font-bold text-base">
            {formatDateLong(selectedDate)}
          </p>
          {selectedDate === todayStr() && <Badge className="text-[10px] mt-0.5 bg-primary/10 text-primary border-0">היום</Badge>}
        </div>
        <button onClick={nextDay} className="p-1 hover:bg-accent rounded-lg transition-colors" disabled={selectedDate >= todayStr()}>
          <ChevronLeft className={cn("w-5 h-5", selectedDate >= todayStr() && "opacity-30")} />
        </button>
      </div>

      {isMissing && (
        <p role="status" className="text-sm rounded-xl px-4 py-3 bg-yellow-50 text-yellow-900 dark:bg-yellow-900/20 dark:text-yellow-300">
          הסימונים הקודמים של היום הזה לא נטענו. אפשר לסמן כרגיל: בלי חיבור הסימונים נשמרים במכשיר ונשלחים כשהוא חוזר.
        </p>
      )}

      {/* Day summary */}
      {dayRecords.length > 0 && (
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { label: 'נוכחים', count: presentCount, cls: 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' },
            { label: 'נעדרים', count: absentCount, cls: 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400' },
            { label: 'איחורים', count: lateCount, cls: 'bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-600' },
          ].map(item => (
            <div key={item.label} className={`rounded-xl py-2 ${item.cls}`}>
              <p className="text-xl font-bold">{item.count}</p>
              <p className="text-xs font-medium">{item.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Quick mark all */}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" className="flex-1 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/20" onClick={() => markAll('present')}>
          <Check className="w-3.5 h-3.5" /> כולם נוכחים
        </Button>
        <Button size="sm" variant="outline" className="flex-1 text-xs gap-1 border-red-300 text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20" onClick={() => markAll('absent')}>
          <X className="w-3.5 h-3.5" /> כולם נעדרים
        </Button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="חפש תלמיד..." className="pr-9" />
      </div>

      <StudentOrderControl order={order} />

      {/* Student list */}
      <div className="space-y-1.5">
        {filtered.map(({ student, label }) => {
          const status = getStatus(student.id);
          const record = getRecord(student.id);
          const canJustify = status === 'absent' || status === 'late';
          return (
            <div key={student.id} className="flex items-center justify-between bg-card border border-border/70 rounded-xl px-4 py-2.5 gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                  {label.charAt(0)}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{label}</p>
                  <div className="flex items-center gap-1 flex-wrap">
                    {order.by === 'father' && fatherName(student) && (
                      <span className="text-xs text-muted-foreground">בן {fatherName(student)}</span>
                    )}
                    {status && (
                      <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${STATUS_CONFIG[status].badge}`}>
                        {STATUS_CONFIG[status].label}
                      </span>
                    )}
                    {canJustify && (
                      <button
                        onClick={() => {
                          setJustifyTarget({ studentId: student.id, studentName: label, status });
                          setJustifyReason(record?.justification_reason || '');
                        }}
                        className={cn(
                          'text-[10px] font-medium px-1.5 py-0.5 rounded-full border inline-flex items-center gap-0.5 transition-colors',
                          record?.justified
                            ? 'bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800'
                            : 'bg-transparent text-muted-foreground border-border hover:bg-accent'
                        )}
                        title={record?.justified ? record.justification_reason || 'מאושר כמוצדק' : 'סמן מסיבה מוצדקת'}
                      >
                        <BadgeCheck className="w-3 h-3" />
                        {record?.justified ? 'מוצדק' : 'מצדיק'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                {Object.entries(STATUS_CONFIG).map(([key, cfg]) => {
                  const Icon = cfg.icon;
                  return (
                    <button
                      key={key}
                      onClick={() => mark(student.id, { status: key })}
                      aria-label={cfg.label}
                      title={cfg.label}
                      className={cn(
                        'w-8 h-8 rounded-lg flex items-center justify-center transition-colors border-2',
                        status === key
                          ? cfg.color + ' border-transparent shadow-sm'
                          : 'bg-muted border-transparent hover:border-border text-muted-foreground'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <p className="text-center text-muted-foreground text-sm py-8">לא נמצאו תלמידים</p>
        )}
      </div>

      {/* Justification dialog */}
      <Dialog open={justifyTarget !== null} onOpenChange={(o) => !o && setJustifyTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              אישור מסיבה מוצדקת — {justifyTarget?.status === 'absent' ? 'נעדר' : 'איחור'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              תלמיד: <span className="font-semibold text-foreground">{justifyTarget?.studentName}</span>
            </p>
            <Textarea
              value={justifyReason}
              onChange={(e) => setJustifyReason(e.target.value)}
              placeholder="הזן סיבה מוצדקת (למשל: תורנות הורים, אירוע משפחתי, תור לרופא...)"
              rows={3}
              autoFocus
            />
            <div className="flex gap-2 justify-between">
              {justifyTarget && getRecord(justifyTarget.studentId)?.justified ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => {
                    mark(justifyTarget.studentId, {
                      status: justifyTarget.status,
                      justified: false,
                      justification_reason: '',
                    });
                    toast.success('בוטל אישור המסיבה');
                    setJustifyTarget(null);
                  }}
                >
                  הסר אישור
                </Button>
              ) : <span />}
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setJustifyTarget(null)}>
                  ביטול
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    mark(justifyTarget.studentId, {
                      status: justifyTarget.status,
                      justified: true,
                      justification_reason: justifyReason.trim(),
                    });
                    toast.success('המסיבה אושרה כמוצדקת');
                    setJustifyTarget(null);
                  }}
                >
                  <BadgeCheck className="w-4 h-4" /> אשר מוצדק
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}