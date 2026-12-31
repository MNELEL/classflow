import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react';
import { MobileSelect, SelectItem } from '@/components/ui/MobileSelect';

/** בחירת סדר הרשימה והיפוך שלו. order הוא מה ש-useStudentOrder מחזיר. */
export default function StudentOrderControl({ order }) {
  const Icon = order.desc ? ArrowUpNarrowWide : ArrowDownWideNarrow;
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-muted-foreground shrink-0">סדר לפי</span>
      <MobileSelect value={order.by} onValueChange={(by) => order.change({ by })} title="סדר הרשימה" className="h-11 flex-1 rounded-xl bg-card">
        {order.options.map((o) => <SelectItem key={o.key} value={o.key}>{o.label}</SelectItem>)}
      </MobileSelect>
      <button
        type="button"
        aria-pressed={order.desc}
        onClick={() => order.change({ desc: !order.desc })}
        className="h-11 px-3 shrink-0 rounded-xl border border-input bg-card text-sm flex items-center gap-1.5 hover:bg-accent transition-colors"
      >
        <Icon className="w-4 h-4" aria-hidden="true" />
        {order.desc ? 'מהסוף להתחלה' : 'מההתחלה לסוף'}
      </button>
    </div>
  );
}
